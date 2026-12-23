import { ConfigService } from '@nestjs/config';
import { stat } from 'fs/promises';
import { PrivateFilesService } from '../../uploads/private-files.service';
import { PackageStorage } from './package-storage';

/** Packages in private storage: they survive a deploy, and no address opens one without our key. */
export class CloudinaryPackageStorage implements PackageStorage {
  private readonly files: PrivateFilesService;

  constructor(config: ConfigService) {
    this.files = new PrivateFilesService(config);
  }

  async save(key: string, path: string): Promise<{ key: string; sizeBytes: number }> {
    await this.files.save(key, path);
    return { key, sizeBytes: (await stat(path)).size };
  }

  open(key: string) {
    return this.files.open(key);
  }

  remove(key: string) {
    return this.files.remove(key);
  }
}
