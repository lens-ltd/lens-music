export enum ContributorRole {
    // Artists
    PRIMARY_ARTIST = 'PRIMARY_ARTIST',
    FEATURED_ARTIST = 'FEATURED_ARTIST',
    VOCALIST = 'VOCALIST',
    BACKING_VOCALS = 'BACKING_VOCALS',
    INSTRUMENTALIST = 'INSTRUMENTALIST',

    // Writing
    SONGWRITER = 'SONGWRITER',
    COMPOSER = 'COMPOSER',
    LYRICIST = 'LYRICIST',

    // Production
    PRODUCER = 'PRODUCER',
    CO_PRODUCER = 'CO_PRODUCER',
    EXECUTIVE_PRODUCER = 'EXECUTIVE_PRODUCER',
    MIXING_ENGINEER = 'MIXING_ENGINEER',
    MASTERING_ENGINEER = 'MASTERING_ENGINEER',
    RECORDING_ENGINEER = 'RECORDING_ENGINEER',

    // Creative
    ARRANGER = 'ARRANGER',
    REMIXER = 'REMIXER',
    DJ = 'DJ',
    CONDUCTOR = 'CONDUCTOR',
    CHOIR_MASTER = 'CHOIR_MASTER',
    NARRATOR = 'NARRATOR',

    // Business
    PUBLISHER = 'PUBLISHER',
    COPYRIGHT_OWNER = 'COPYRIGHT_OWNER',
}

/**
 * Where a contributor stands. It is never set by hand: it follows the
 * contributor's latest verification request (VER-1).
 */
export enum ContributorVerificationStatus {
    /** Not used since verification requests; kept for rows written before them. */
    PENDING = 'PENDING',
    VERIFIED = 'VERIFIED',
    /** Never asked. */
    NOT_VERIFIED = 'NOT_VERIFIED',
    PENDING_VERIFICATION = 'PENDING_VERIFICATION',
    /** The reviewer asked for more evidence. */
    NEEDS_INFO = 'NEEDS_INFO',
    REJECTED = 'REJECTED',
}

export enum VerificationRequestStatus {
    PENDING = 'PENDING',
    NEEDS_INFO = 'NEEDS_INFO',
    APPROVED = 'APPROVED',
    REJECTED = 'REJECTED',
    /** Was approved, and no longer holds: see `IDENTITY_CHANGED`. */
    CLOSED = 'CLOSED',
}

/** The contributor status each request status means. */
export const CONTRIBUTOR_STATUS_OF_REQUEST: Record<VerificationRequestStatus, ContributorVerificationStatus> = {
    [VerificationRequestStatus.PENDING]: ContributorVerificationStatus.PENDING_VERIFICATION,
    [VerificationRequestStatus.NEEDS_INFO]: ContributorVerificationStatus.NEEDS_INFO,
    [VerificationRequestStatus.APPROVED]: ContributorVerificationStatus.VERIFIED,
    [VerificationRequestStatus.REJECTED]: ContributorVerificationStatus.REJECTED,
    [VerificationRequestStatus.CLOSED]: ContributorVerificationStatus.NOT_VERIFIED,
};

/** What a reviewer can decide. A request is closed by the system only. */
export type VerificationDecision = Exclude<
    VerificationRequestStatus,
    VerificationRequestStatus.PENDING | VerificationRequestStatus.CLOSED
>;

/** What a verification is about. Changing any of these on a verified contributor ends it. */
export const VERIFIED_IDENTITY_FIELDS = ['name', 'displayName', 'type', 'isni', 'ipi', 'ipn'] as const;

/** Why an approved request was closed. */
export const IDENTITY_CHANGED = 'IDENTITY_CHANGED';

/**
 * The reasons a reviewer can give (VER-3). A fixed list, so decisions can be
 * counted and compared; `OTHER` needs a note.
 */
export const VERIFICATION_REASONS: Record<VerificationDecision, readonly string[]> = {
    [VerificationRequestStatus.APPROVED]: ['PROFILES_MATCH', 'KNOWN_TO_LENS', 'OTHER'],
    [VerificationRequestStatus.NEEDS_INFO]: ['MORE_LINKS_NEEDED', 'LINKS_UNREACHABLE', 'NAME_MISMATCH', 'OTHER'],
    [VerificationRequestStatus.REJECTED]: [
        'NOT_THE_ARTIST',
        'PROFILES_DO_NOT_MATCH',
        'DUPLICATE_CONTRIBUTOR',
        'INSUFFICIENT_EVIDENCE',
        'OTHER',
    ],
};

/** A claim older than this no longer holds a request. */
export const VERIFICATION_CLAIM_MINUTES = 60;

export enum ContributorProfileLinkType {
    WEBSITE = 'WEBSITE',
    FACEBOOK = 'FACEBOOK',
    TWITTER = 'TWITTER',
    INSTAGRAM = 'INSTAGRAM',
    YOUTUBE = 'YOUTUBE',
    SPOTIFY = 'SPOTIFY',
    APPLE_MUSIC = 'APPLE_MUSIC',
    DEEZER = 'DEEZER',
    TIDAL = 'TIDAL',
    AMAZON_MUSIC = 'AMAZON_MUSIC',
    GOOGLE_MUSIC = 'GOOGLE_MUSIC',
    SOUNDCLOUD = 'SOUNDCLOUD',
    TIKTOK = 'TIKTOK',
}

export enum ContributorType {
    INDIVIDUAL = 'INDIVIDUAL',
    GROUP = 'GROUP',
    ORCHESTRA = 'ORCHESTRA',
    CHOIR = 'CHOIR',
    OTHER = 'OTHER',
}
