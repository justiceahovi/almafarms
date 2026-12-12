import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { CryptoService } from '../crypto/crypto.service.js';

/** Keeps files encrypted in a folder. The key is also what each file is bound to. */
@Injectable()
export class DocumentStore {
  private readonly folder: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly crypto: CryptoService,
  ) {
    this.folder = path.resolve(config.get('DOCUMENTS_DIR', { infer: true }));
  }

  async write(key: string, content: Uint8Array): Promise<void> {
    const file = this.locate(key);
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, this.crypto.encryptBytes(content, `document:${key}`), {
      flag: 'wx',
      mode: 0o600,
    });
  }

  async read(key: string): Promise<Buffer> {
    return this.crypto.decryptBytes(await readFile(this.locate(key)), `document:${key}`);
  }

  async remove(key: string): Promise<void> {
    await rm(this.locate(key), { force: true });
  }

  private locate(key: string): string {
    if (!/^[0-9a-f-]{36}$/.test(key)) throw new Error('Not a document key');
    return path.join(this.folder, key.slice(0, 2), key);
  }
}
