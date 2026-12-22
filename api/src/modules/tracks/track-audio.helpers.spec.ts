import { AudioFileType } from '../../entities/audio-file.entity';
import {
  audioTypeFromContainer,
  isOwnCloudinaryUrl,
  titleFromFilename,
} from './track-audio.helpers';

describe('track audio helpers', () => {
  it('makes a title from a file name', () => {
    expect(titleFromFilename('01 - Night_bus (final).wav')).toBe('Night bus (final)');
    expect(titleFromFilename('02. Daybreak.flac')).toBe('Daybreak');
    expect(titleFromFilename('3_First light.WAV')).toBe('First light');
    expect(titleFromFilename('C:\\masters\\Intro.wav')).toBe('Intro');
    expect(titleFromFilename('1999.wav')).toBe('1999');
    expect(titleFromFilename('24 Hours.wav')).toBe('24 Hours');
    expect(titleFromFilename('07 Seven days.wav')).toBe('Seven days');
    expect(titleFromFilename('song')).toBe('song');
  });

  it('accepts only files in our own storage account', () => {
    const cloud = 'lens';
    expect(isOwnCloudinaryUrl('https://res.cloudinary.com/lens/video/upload/v1/a.wav', cloud)).toBe(true);
    expect(isOwnCloudinaryUrl('https://res.cloudinary.com/other/video/upload/v1/a.wav', cloud)).toBe(false);
    expect(isOwnCloudinaryUrl('http://res.cloudinary.com/lens/video/upload/v1/a.wav', cloud)).toBe(false);
    expect(isOwnCloudinaryUrl('https://res.cloudinary.com.evil.test/lens/a.wav', cloud)).toBe(false);
    expect(isOwnCloudinaryUrl('https://169.254.169.254/lens/latest', cloud)).toBe(false);
    expect(isOwnCloudinaryUrl('not a url', cloud)).toBe(false);
    expect(isOwnCloudinaryUrl('https://res.cloudinary.com/lens/a.wav', undefined)).toBe(false);
  });

  it('names the file type from what is inside the file', () => {
    expect(audioTypeFromContainer('WAVE', 'PCM')).toBe(AudioFileType.WAV);
    expect(audioTypeFromContainer('FLAC', 'FLAC')).toBe(AudioFileType.FLAC);
    expect(audioTypeFromContainer('MPEG', 'MPEG 1 Layer 3')).toBe(AudioFileType.MP3_320);
    expect(audioTypeFromContainer('M4A/mp42/isom', 'MPEG-4/AAC')).toBe(AudioFileType.AAC);
    expect(audioTypeFromContainer('Ogg', 'Vorbis I')).toBe(AudioFileType.OGG);
    expect(audioTypeFromContainer(undefined, undefined)).toBe(AudioFileType.ORIGINAL);
  });
});
