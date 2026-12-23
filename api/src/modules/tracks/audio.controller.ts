import {
  BadGatewayException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import { Readable } from 'stream';
import { Repository } from 'typeorm';
import { Public } from '../../common/decorators/permissions.decorator';
import { AudioFile, AudioFileType } from '../../entities/audio-file.entity';
import { audioReadUrl } from '../uploads/audio-location';
import { readAudioLink } from './audio-link';
import { isOwnCloudinaryUrl } from './track-audio.helpers';

const CONTENT_TYPES: Partial<Record<AudioFileType, string>> = {
  [AudioFileType.WAV]: 'audio/wav',
  [AudioFileType.FLAC]: 'audio/flac',
  [AudioFileType.MP3_320]: 'audio/mpeg',
  [AudioFileType.MP3_128]: 'audio/mpeg',
  [AudioFileType.AAC]: 'audio/mp4',
  [AudioFileType.OGG]: 'audio/ogg',
};
// Before the server has read a file, its name is what is known.
const TYPE_BY_NAME: Record<string, string> = { wav: 'audio/wav', flac: 'audio/flac' };

const contentTypeOf = (file: AudioFile): string =>
  CONTENT_TYPES[file.fileType] ??
  TYPE_BY_NAME[file.storagePath.split('.').pop()?.toLowerCase() ?? ''] ??
  'application/octet-stream';

/** Plays private audio through the API, so its address in storage is never given out (SEC-9). */
@Controller('audio')
export class AudioController {
  constructor(@InjectRepository(AudioFile) private readonly audioFiles: Repository<AudioFile>) {}

  @Get()
  @Public('the link carries its own permission, for 10 minutes')
  async play(
    @Query('token') token: unknown,
    @Headers('range') range: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const audioFileId = readAudioLink(token);
    if (!audioFileId) {
      throw new ForbiddenException({ message: 'This link has expired. Open the audio again.', code: 'audio.linkExpired' });
    }
    const file = await this.audioFiles.findOne({ where: { id: audioFileId } });
    if (!file || !isOwnCloudinaryUrl(file.storagePath, process.env.CLOUDINARY_CLOUD_NAME)) {
      throw new NotFoundException('Audio file not found');
    }

    // Stops reading from storage when the listener closes the page or seeks.
    const listener = new AbortController();
    response.on('close', () => listener.abort());
    const headers: Record<string, string> = { 'accept-encoding': 'identity' };
    if (range && /^bytes=(\d+-\d*|-\d+)$/.test(range)) headers.range = range;
    const stored = await fetch(audioReadUrl(file.storagePath), { headers, redirect: 'error', signal: listener.signal }).catch(
      () => null,
    );

    if (stored?.status === 404) throw new NotFoundException('Audio file not found');
    if (!stored?.body || ![200, 206, 416].includes(stored.status)) {
      throw new BadGatewayException('The audio could not be read. Please try again.');
    }
    response.status(stored.status).set({
      'Content-Type': contentTypeOf(file),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      // The site is on another address than the API.
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    for (const name of ['content-length', 'content-range']) {
      const value = stored.headers.get(name);
      if (value) response.setHeader(name, value);
    }
    // A listener who leaves is not an error worth logging.
    return new StreamableFile(Readable.fromWeb(stored.body as never)).setErrorLogger(() => undefined);
  }
}
