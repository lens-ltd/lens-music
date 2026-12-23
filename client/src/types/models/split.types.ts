export type SplitSheetStatus = 'WAITING' | 'ACTIVE' | 'DECLINED' | 'WITHDRAWN';
export type SplitShareStatus = 'WAITING' | 'ACCEPTED' | 'DECLINED';

/** Shares are hundredths of a percent: 2500 is 25%. */
export interface SplitSheet {
  id: string;
  /** Applies to sales from this day on. */
  effectiveFrom: string;
  status: SplitSheetStatus;
  createdAt: string;
  shares: Array<{
    id: string;
    /** Null is the workspace that owns the release. */
    email: string | null;
    basisPoints: number;
    status: SplitShareStatus;
  }>;
}

/** A share somebody offered the signed-in person. */
export interface MySplit {
  id: string;
  basisPoints: number;
  status: SplitShareStatus;
  sheetStatus: SplitSheetStatus;
  effectiveFrom: string;
  createdAt: string;
  trackTitle: string;
  releaseTitle: string | null;
  workspaceName: string;
}

export interface SplitProposal {
  effectiveFrom: string;
  ownerBasisPoints: number;
  shares: Array<{ email: string; basisPoints: number }>;
}
