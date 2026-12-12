import { createHash, randomUUID } from 'node:crypto';
import { type DocumentKind, MAX_DOCUMENT_BYTES } from '@almafarms/shared';
import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { SessionService } from '../auth/session.service.js';
import { badRequest, notFound } from '../common/errors.js';
import type { Document, User } from '../generated/prisma/client.js';
import { lockInvestor } from '../kyc/investor-state.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DocumentStore } from './document-store.js';
import { detectFileType } from './file-type.js';

const LINK_SECONDS = 5 * 60;
const LINK = 'document';
const OUTSIDE_LINK = 'own-document';
const VIEWED: Partial<Record<Document['kind'], string>> = {
  deposit_receipt: 'deposit.receipt_viewed',
  investment_agreement: 'investment.agreement_viewed',
};

type StoredFile = Pick<Document, 'storageKey' | 'contentType' | 'size' | 'sha256'>;

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: DocumentStore,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  /** Replaces an earlier file of the same kind that was never sent for review. */
  async upload(user: User, kind: DocumentKind, body: AsyncIterable<Buffer>): Promise<Document> {
    const content = await readLimited(body);
    const contentType = detectFileType(content);
    if (!contentType || (contentType === 'application/pdf' && kind !== 'qualified_proof')) {
      throw badRequest(
        'unsupported_file',
        kind === 'qualified_proof'
          ? 'Use a photo (JPG or PNG) or a PDF'
          : 'Use a photo, as JPG or PNG',
      );
    }

    const { document, replaced } = await this.withFiles([content], contentType, ([file]) =>
      this.prisma.$transaction(async (db) => {
        await lockInvestor(db, user.id, 'full');
        const unsent = { ownerId: user.id, kind, kycChecks: { none: {} } };
        const replaced = await db.document.findMany({ where: unsent });
        await db.document.deleteMany({ where: unsent });
        const document = await db.document.create({
          data: { ownerId: user.id, kind, ...file! },
        });
        await this.audit.record(db, {
          action: 'kyc.document_uploaded',
          entity: 'user',
          entityId: user.id,
          after: { kind },
        });
        return { document, replaced };
      }),
    );
    await Promise.all(replaced.map((old) => this.discard(old.storageKey)));
    return document;
  }

  /** Proof of a bank transfer, from the investor or from staff who got it another way. */
  async uploadReceipt(owner: User, body: AsyncIterable<Buffer>): Promise<Document> {
    const content = await readLimited(body);
    const contentType = detectFileType(content);
    if (!contentType) throw badRequest('unsupported_file', 'Use a photo (JPG or PNG) or a PDF');
    return this.withFiles([content], contentType, ([file]) =>
      this.prisma.$transaction(async (db) => {
        const document = await db.document.create({
          data: { ownerId: owner.id, kind: 'deposit_receipt', ...file! },
        });
        await this.audit.record(db, {
          action: 'deposit.receipt_uploaded',
          entity: 'user',
          entityId: owner.id,
        });
        return document;
      }),
    );
  }

  async readPdf(body: AsyncIterable<Buffer>): Promise<Buffer> {
    const content = await readLimited(body);
    if (detectFileType(content) !== 'application/pdf') {
      throw badRequest('unsupported_file', 'Use a PDF');
    }
    return content;
  }

  /** Stores files, then runs the work that saves rows for them. Removes them if it fails. */
  async withFiles<T>(
    contents: Buffer[],
    contentType: string,
    work: (files: StoredFile[]) => Promise<T>,
  ): Promise<T> {
    const files = contents.map((content) => ({
      storageKey: randomUUID(),
      contentType,
      size: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
    }));
    try {
      await Promise.all(
        files.map(({ storageKey }, index) => this.store.write(storageKey, contents[index]!)),
      );
      return await work(files);
    } catch (error) {
      await Promise.all(files.map(({ storageKey }) => this.discard(storageKey)));
      throw error;
    }
  }

  /** Expires in minutes, and works only for the person it was made for. */
  link(document: Document, viewer: User): Promise<string> {
    return this.sessions.sign({ doc: document.id, sub: viewer.id }, LINK, LINK_SECONDS);
  }

  /** For someone who may see it, to open in a browser where they are not signed in. */
  outsideLink(document: Document): Promise<string> {
    return this.sessions.sign({ doc: document.id }, OUTSIDE_LINK, LINK_SECONDS);
  }

  async openOutside(link: string): Promise<{ document: Document; content: Buffer }> {
    const claims = await this.sessions.verify(link, OUTSIDE_LINK);
    const document =
      typeof claims?.doc === 'string'
        ? await this.prisma.document.findUnique({ where: { id: claims.doc } })
        : null;
    if (!document) throw notFound('This link has expired. Open it from the app again.');
    return { document, content: await this.store.read(document.storageKey) };
  }

  async open(link: string, viewer: User): Promise<{ document: Document; content: Buffer }> {
    const claims = await this.sessions.verify(link, LINK);
    const document =
      claims?.sub === viewer.id && typeof claims.doc === 'string'
        ? await this.prisma.document.findUnique({ where: { id: claims.doc } })
        : null;
    if (!document) throw notFound('This link has expired. Reload the page and try again.');
    const content = await this.store.read(document.storageKey);
    // Every investor may read a report, so which staff opened one is not worth keeping.
    if (document.kind !== 'report_pdf') {
      await this.audit.record(this.prisma, {
        action: VIEWED[document.kind] ?? 'kyc.document_viewed',
        entity: 'user',
        entityId: document.ownerId,
        after: { kind: document.kind },
      });
    }
    return { document, content };
  }

  /** A file left behind is encrypted and unreachable, so it is logged and not an error. */
  async discard(storageKey: string): Promise<void> {
    await this.store.remove(storageKey).catch((error: unknown) => {
      this.logger.error(`Could not remove document file ${storageKey}`, error);
    });
  }
}

/** Stops reading at the limit, whatever size the sender announced. */
async function readLimited(body: AsyncIterable<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of body) {
    size += part.length;
    if (size > MAX_DOCUMENT_BYTES) {
      throw badRequest('file_too_large', 'This file is too large. Use one under 10 MB.');
    }
    parts.push(part);
  }
  return Buffer.concat(parts);
}
