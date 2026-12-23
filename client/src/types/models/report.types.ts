export type ReportStatus = 'WAITING' | 'IMPORTING' | 'IMPORTED' | 'FAILED';

export interface ReportIssue {
  row?: number;
  message: string;
}

export interface ReportListItem {
  id: string;
  name: string;
  status: ReportStatus;
  partner: { id: string; name: string } | null;
  periodStart: string | null;
  periodEnd: string | null;
  lineCount: number;
  matchedCount: number;
  sizeBytes: number;
  issues: ReportIssue[];
  importedAt: string | null;
  createdAt: string;
}

/** Amounts are whole minor units as text, e.g. cents or francs. */
export interface ReportTotal {
  currency: string;
  units: string;
  netMinor: string;
  matchedNetMinor: string;
  postedNetMinor: string;
}

export interface ReportPosting {
  id: string;
  createdAt: string;
  undoneAt: string | null;
  lineCount: number;
}

export interface ReportDetail extends ReportListItem {
  totals: ReportTotal[];
  /** Lines with a release that are not in the accounts yet. */
  readyCount: number;
  postings: ReportPosting[];
}

export interface UnmatchedLine {
  isrc: string | null;
  upc: string | null;
  title: string | null;
  artist: string | null;
  currency: string;
  lineCount: number;
  units: string;
  netMinor: string;
}

interface Envelope<T> {
  message: string;
  data: T;
}
interface Page<T> {
  rows: T[];
  totalCount: number;
  totalPages: number;
}

export type ReportListResponse = Envelope<Page<ReportListItem>>;
export type ReportResponse = Envelope<ReportDetail>;
export type UnmatchedLinesResponse = Envelope<Page<UnmatchedLine>>;
export type ReportPartnersResponse = Envelope<Array<{ id: string; name: string }>>;
