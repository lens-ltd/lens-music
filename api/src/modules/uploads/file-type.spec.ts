import { audioTypeOf, imageTypeOf } from './file-type';

const bytes = (text: string) => Buffer.from(text, 'latin1');

describe('file types by content', () => {
  it.each([
    ['RIFF\x24\0\0\0WAVEfmt ', 'wav'],
    ['RF64\xff\xff\xff\xffWAVEds64', 'wav'],
    ['fLaC\0\0\0\x22', 'flac'],
    ['RIFF\x24\0\0\0WEBPVP8 ', null],
    ['ID3\x04\0\0', null],
    ['<!doctype html>', null],
    ['', null],
  ])('audio %j is %s', (head, type) => expect(audioTypeOf(bytes(head))).toBe(type));

  it.each([
    ['\xff\xd8\xff\xe0', 'jpeg'],
    ['\x89PNG\r\n\x1a\n', 'png'],
    ['RIFF\x24\0\0\0WEBPVP8 ', null],
    ['<svg xmlns="http://www.w3.org/2000/svg">', null],
    ['GIF89a', null],
  ])('image %j is %s', (head, type) => expect(imageTypeOf(bytes(head))).toBe(type));
});
