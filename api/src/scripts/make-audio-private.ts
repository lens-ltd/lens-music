import 'dotenv/config';
import 'reflect-metadata';
import { AppDataSource } from '../data-source';
import { makeAudioPrivate } from '../modules/tracks/make-audio-private';
import { CloudinaryAudioUploaderService } from '../modules/uploads/cloudinary-audio-uploader.service';
import logger from '../utils/logger';

/**
 * Moves audio uploaded before private storage existed. Run it after the new
 * API is live: the old one cannot play a file that has moved.
 *
 *   npm run audio:make-private            # dry run: counts only, changes nothing
 *   npm run audio:make-private -- --apply # move the files
 */
const apply = process.argv.includes('--apply');

const run = async () => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName) throw new Error('CLOUDINARY_CLOUD_NAME is not set');
  logger.info(`${apply ? 'Moving audio' : 'Dry run'}: database ${process.env.DB_NAME} on ${process.env.DB_HOST}, storage ${cloudName}.`);

  await AppDataSource.initialize();
  try {
    const report = await makeAudioPrivate(AppDataSource, new CloudinaryAudioUploaderService(), {
      apply,
      cloudName,
      onProgress: (done, total) => done % 50 === 0 && logger.info(`${done} of ${total}`),
    });
    logger.info(report, apply ? 'Done. Run it again if any file failed.' : 'Nothing was changed.');
    if (report.failed.length > 0) process.exitCode = 1;
  } finally {
    await AppDataSource.destroy();
  }
};

run().catch((error) => {
  logger.error(error, 'Moving audio failed');
  process.exit(1);
});
