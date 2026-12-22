/** A person or company named in a message. */
export interface ErnParty {
  name: string;
  isni?: string;
  ipi?: string;
  ipn?: string;
  dpid?: string;
}

/**
 * The local references of one ERN message. They are handed out in the order
 * things are registered, and the builders register in a fixed order, so the
 * same release always gets the same references (golden files depend on it).
 *
 *   R0       the main release
 *   R1, R2…  track releases, in track order
 *   A1, A2…  resources: sound recordings in track order, then the cover
 *   T1, T2…  technical details, one per resource file
 *   P1, P2…  parties, in the order `party-list.builder` collects them
 *   V1       release visibility
 */
export class ErnReferenceManager {
  private readonly parties = new Map<string, { ref: string; party: ErnParty }>();
  private readonly resources = new Map<string, string>();
  private readonly trackReleases = new Map<string, string>();

  /** Registers a party once; a second call with the same key returns the first reference. */
  registerParty(key: string, party: ErnParty): string {
    const existing = this.parties.get(key);
    if (existing) return existing.ref;
    const ref = `P${this.parties.size + 1}`;
    this.parties.set(key, { ref, party });
    return ref;
  }

  /** The reference of a registered party. Throws for one nobody registered. */
  partyRef(key: string): string {
    const entry = this.parties.get(key);
    if (!entry) {
      throw new Error(`ERN party "${key}" is referenced but was never registered`);
    }
    return entry.ref;
  }

  hasParty(key: string): boolean {
    return this.parties.has(key);
  }

  allParties(): Array<{ ref: string; party: ErnParty }> {
    return Array.from(this.parties.values());
  }

  /** The resource reference for a key (a track id, or "cover"), created on first use. */
  resourceRef(key: string): string {
    const existing = this.resources.get(key);
    if (existing) return existing;
    const ref = `A${this.resources.size + 1}`;
    this.resources.set(key, ref);
    return ref;
  }

  /** Technical details share the number of their resource. */
  technicalRef(key: string): string {
    return `T${this.resourceRef(key).slice(1)}`;
  }

  mainReleaseRef(): string {
    return 'R0';
  }

  trackReleaseRef(trackId: string): string {
    const existing = this.trackReleases.get(trackId);
    if (existing) return existing;
    const ref = `R${this.trackReleases.size + 1}`;
    this.trackReleases.set(trackId, ref);
    return ref;
  }

  visibilityRef(): string {
    return 'V1';
  }
}
