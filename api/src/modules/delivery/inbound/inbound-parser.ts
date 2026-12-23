import { StatusUpdate } from '../adapters/delivery-adapter.interface';

export interface InboundFile {
  name: string;
  content: Buffer;
}

/**
 * Reads the files of one partner. Recipients differ in what they send back, so
 * each gets its own, written from its documentation. It only reads: which
 * delivery an update is about is looked up among that partner's deliveries.
 */
export interface InboundParser {
  /** The slug of the partner. */
  readonly partner: string;
  /** Throws `UnreadableFileError` when the file makes no sense. */
  parse(file: InboundFile): StatusUpdate[];
}

/** One per partner that sends files. None yet. */
export const INBOUND_PARSERS = Symbol('INBOUND_PARSERS');
