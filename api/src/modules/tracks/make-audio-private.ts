import { DataSource } from 'typeorm';
import { AudioFile } from '../../entities/audio-file.entity';
import { AudioLocation, parseAudioUrl, storedAudioUrl } from '../uploads/audio-location';

export interface MoveReport {
  alreadyPrivate: number;
  toMove: number;
  moved: number;
  /** Not in our storage, so not ours to move. */
  elsewhere: string[];
  failed: Array<{ audioFileId: string; reason: string }>;
}

/**
 * Moves the audio uploaded before SEC-9 into private storage, one file at a
 * time. Each row is written as soon as its file has moved, so it can be
 * stopped and started again at any point.
 */
export async function makeAudioPrivate(
  dataSource: DataSource,
  storage: { makePrivate(publicId: string): Promise<AudioLocation> },
  options: { apply: boolean; cloudName: string; onProgress?: (done: number, total: number) => void },
): Promise<MoveReport> {
  const files = dataSource.getRepository(AudioFile);
  const rows = await files.find({ select: ['id', 'storagePath'], order: { id: 'ASC' } });
  const report: MoveReport = { alreadyPrivate: 0, toMove: 0, moved: 0, elsewhere: [], failed: [] };

  for (const [index, { id, storagePath }] of rows.entries()) {
    const location = parseAudioUrl(storagePath, options.cloudName);
    if (!location) {
      report.elsewhere.push(id);
    } else if (location.type === 'authenticated') {
      report.alreadyPrivate += 1;
    } else {
      report.toMove += 1;
      if (options.apply) {
        try {
          const moved = await storage.makePrivate(location.publicId);
          await files.update(
            { id, storagePath },
            { storagePath: storedAudioUrl(moved, options.cloudName), cloudinaryPublicId: moved.publicId },
          );
          report.moved += 1;
        } catch (error) {
          const reason = (error as { message?: string })?.message ?? String(error);
          report.failed.push({ audioFileId: id, reason });
        }
      }
    }
    options.onProgress?.(index + 1, rows.length);
  }
  return report;
}
