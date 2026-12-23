import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream } from 'fs';
import { copyFile, mkdir, rm, stat } from 'fs/promises';
import { tmpdir } from 'os';
import { dirname, join, normalize, sep } from 'path';
import { Readable } from 'stream';

export const PACKAGE_STORAGE = Symbol('PACKAGE_STORAGE');

/**
 * Where built packages are kept, under `Delivery.packageKey`. Callers only
 * know keys, so the engine behind it can change: `DELIVERY_PACKAGE_STORAGE`
 * picks the local disk or private object storage.
 */
export interface PackageStorage {
  /** Stores the file at `path` under `key` and returns its size. */
  save(key: string, path: string): Promise<{ key: string; sizeBytes: number }>;
  /** The stored package, or null when it is no longer kept. */
  open(key: string): Promise<{ stream: Readable; sizeBytes: number | null } | null>;
  remove(key: string): Promise<void>;
}

/**
 * Packages on the local disk, under `DELIVERY_PACKAGE_DIR`. On a host whose
 * disk does not survive a deploy the packages do not either; a delivery can
 * always be built again from the masters.
 */
@Injectable()
export class LocalDiskPackageStorage implements PackageStorage {
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root =
      config.get<string>('DELIVERY_PACKAGE_DIR')?.trim() || join(tmpdir(), 'lens-delivery-packages');
  }

  private pathFor(key: string): string {
    const path = normalize(join(this.root, key));
    if (!path.startsWith(normalize(this.root) + sep)) {
      throw new Error('Package key leaves the storage directory');
    }
    return path;
  }

  async save(key: string, path: string): Promise<{ key: string; sizeBytes: number }> {
    const target = this.pathFor(key);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(path, target);
    return { key, sizeBytes: (await stat(target)).size };
  }

  async open(key: string): Promise<{ stream: Readable; sizeBytes: number } | null> {
    const path = this.pathFor(key);
    try {
      const { size } = await stat(path);
      return { stream: createReadStream(path), sizeBytes: size };
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }
}
