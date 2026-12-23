import { XMLParser, XMLValidator } from 'fast-xml-parser';

export const MAX_INBOUND_BYTES = 5 * 1024 * 1024;

export class UnreadableFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnreadableFileError';
  }
}

// Everything stays text: "007" is a code, not a number.
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  ignoreDeclaration: true,
  parseTagValue: false,
  parseAttributeValue: false,
  htmlEntities: true,
});

/**
 * XML from outside as a plain object. A document type is refused whole: it is
 * the only place an entity can be declared, so nothing in the file can read
 * another file, open an address or grow in memory. No partner message needs one.
 */
export function parsePartnerXml(content: Buffer): Record<string, unknown> {
  if (content.length > MAX_INBOUND_BYTES) throw new UnreadableFileError('The file is too large');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    throw new UnreadableFileError('The file is not UTF-8 text');
  }
  // Another encoding could hide the declaration from the test below.
  if (text.includes('\0')) throw new UnreadableFileError('The file is not UTF-8 text');
  if (/<!(DOCTYPE|ENTITY)/i.test(text)) {
    throw new UnreadableFileError('The file declares a document type, which is not allowed');
  }
  try {
    if (XMLValidator.validate(text) === true) return parser.parse(text) as Record<string, unknown>;
  } catch {
    // Said below, like any other broken file.
  }
  throw new UnreadableFileError('The file is not valid XML');
}
