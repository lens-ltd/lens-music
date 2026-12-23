import { ContributorType, ContributorVerificationStatus } from './contributor.types';

export type VerificationRequestStatus = 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED' | 'CLOSED';
export type VerificationDecision = Exclude<VerificationRequestStatus, 'PENDING' | 'CLOSED'>;

interface PersonRef {
  id: string;
  name: string;
  email?: string;
}

/** A document given as evidence. Listed only for those who may open it. */
export interface VerificationFile {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
}

/** One ask to verify a contributor, with its evidence and how it ended. */
export interface VerificationRequest {
  id: string;
  contributorId: string;
  status: VerificationRequestStatus;
  links: string[];
  files: VerificationFile[];
  note: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reasonCode: string | null;
  reasonNote: string | null;
  claimedAt: string | null;
  requestedBy: PersonRef | null;
  reviewedBy: PersonRef | null;
  claimedBy: PersonRef | null;
}

export interface VerificationQueueRow extends VerificationRequest {
  contributor: { id: string; name?: string; displayName?: string; type?: ContributorType };
}

export interface VerificationRequestDetail extends VerificationRequest {
  contributor: {
    id: string;
    name?: string;
    displayName?: string;
    type?: ContributorType;
    country?: string;
    email?: string;
    profileLinks?: Array<{ type?: string; url: string }>;
    verificationStatus: ContributorVerificationStatus;
    isni?: string;
    ipi?: string;
    ipn?: string;
    createdAt: string;
  };
  /** Other contributors that go by the same name. */
  sameName: Array<{
    id: string;
    name?: string;
    displayName?: string;
    type?: ContributorType;
    verificationStatus: ContributorVerificationStatus;
    createdAt: string;
    createdBy: PersonRef | null;
  }>;
  /** Earlier asks for this contributor. */
  contributorHistory: VerificationRequest[];
  /** What the same requester asked for other contributors. */
  requesterHistory: Array<{
    id: string;
    status: VerificationRequestStatus;
    createdAt: string;
    reasonCode: string | null;
    contributor: { id: string; name: string };
  }>;
}

export interface VerificationReasons {
  reasons: Record<VerificationDecision, string[]>;
  claimMinutes: number;
}
