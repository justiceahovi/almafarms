import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { CryptoService } from '../crypto/crypto.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  KYC_QUEUE,
  KYC_SEND_JOB,
  KYC_SWEEP_EVERY_MS,
  KYC_SWEEP_JOB,
} from '../queue/queue.constants.js';
import { KycProvider } from './kyc-provider.js';
import { cardContext } from './kyc.service.js';

/** Sends identity checks to the provider. Runs in the worker process only. */
@Processor(KYC_QUEUE)
export class KycProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly provider: KycProvider,
    @InjectQueue(KYC_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      KYC_SWEEP_JOB,
      { every: KYC_SWEEP_EVERY_MS },
      { name: KYC_SWEEP_JOB, opts: { attempts: 1, removeOnComplete: 10 } },
    );
  }

  async process(job: Job<{ checkId?: string }>): Promise<void> {
    if (job.name === KYC_SEND_JOB && job.data.checkId) return this.send(job.data.checkId);
    if (job.name === KYC_SWEEP_JOB) return this.sweep();
    throw new Error(`Unknown identity check job: ${job.name}`);
  }

  async send(checkId: string): Promise<void> {
    const check = await this.prisma.kycCheck.findUniqueOrThrow({ where: { id: checkId } });
    if (check.providerJobId || check.status !== 'pending') return;
    const providerJobId = await this.provider.submit({
      reference: check.id,
      ghanaCardNumber: this.crypto.decrypt(check.ghanaCardNo, cardContext(check.userId)),
    });
    await this.prisma.kycCheck.updateMany({
      where: { id: check.id, providerJobId: null },
      data: { providerJobId },
    });
  }

  /** Picks up checks whose job was lost, or failed too often while the provider was down. */
  private async sweep(): Promise<void> {
    if (this.provider.name === 'none') return;
    const unsent = await this.prisma.kycCheck.findMany({
      where: {
        status: 'pending',
        providerJobId: null,
        createdAt: { lt: new Date(Date.now() - KYC_SWEEP_EVERY_MS) },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 50,
    });
    const results = await Promise.allSettled(unsent.map(({ id }) => this.send(id)));
    const errors = results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason as Error] : [],
    );
    if (errors.length > 0) throw new AggregateError(errors, 'Could not send identity checks');
  }
}
