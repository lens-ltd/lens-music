import { MAX_INBOUND_BYTES, parsePartnerXml, UnreadableFileError } from './partner-xml';

describe('XML from partners', () => {
  const parse = (text: string) => parsePartnerXml(Buffer.from(text));

  it('reads a plain message', () => {
    expect(parse('<?xml version="1.0"?><a x="1"><b>Umuziki &amp; co</b><b>2</b></a>')).toEqual({
      a: { '@x': '1', b: ['Umuziki & co', '2'] },
    });
  });

  it.each([
    ['a file read through an entity', '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>'],
    ['an address behind an entity', '<!DOCTYPE a SYSTEM "http://169.254.169.254/"><a/>'],
    ['entities that multiply', '<!DOCTYPE a [<!ENTITY x "xx"><!ENTITY y "&x;&x;">]><a>&y;</a>'],
    ['a declaration in lower case', '<!doctype a [<!ENTITY x "1">]><a>&x;</a>'],
  ])('refuses %s', (_name, text) => {
    expect(() => parse(text)).toThrow('document type');
  });

  it('refuses another encoding, broken XML and a file over the limit', () => {
    const hidden = Buffer.from('<!DOCTYPE a [<!ENTITY x "1">]><a>&x;</a>', 'utf16le');
    expect(() => parsePartnerXml(hidden)).toThrow('UTF-8');
    for (const text of ['<a><b></a>', 'not xml', '']) {
      expect(() => parse(text)).toThrow(UnreadableFileError);
    }
    expect(() => parsePartnerXml(Buffer.alloc(MAX_INBOUND_BYTES + 1))).toThrow('too large');
  });
});
