import { lookup as dnsLookup, LookupAddress, LookupOptions } from 'dns';
import { BlockList, isIP } from 'net';

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv4');
}
// Teredo and other protocol addresses, documentation, and 6to4, which can carry a private IPv4.
blocked.addSubnet('2001::', 23, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');

/** Whether an address is on the public internet, and not this machine or its network. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family === 6) return global6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
  return false;
}

export interface HostPolicy {
  /** Host names partners may use, from `PARTNER_HOSTS`. Nothing else is contacted. */
  hosts: readonly string[];
  /** For a mock server on this machine. Only tests set it. */
  allowPrivate?: boolean;
}

export const parsePartnerHosts = (value?: string): string[] =>
  (value ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);

/** Why a partner's host may not be contacted, or null when it may. */
export function hostProblem(host: string | undefined, policy: HostPolicy): string | null {
  if (!host) return 'The partner has no host';
  if (!policy.hosts.includes(host.toLowerCase())) {
    return `"${host}" is not in PARTNER_HOSTS`;
  }
  if (isIP(host.replace(/^\[|\]$/g, '')) && !policy.allowPrivate) {
    return 'A partner is reached by host name, not by address';
  }
  return null;
}

export class PrivateAddressError extends Error {
  constructor() {
    super('The partner host resolves to a private address');
    this.name = 'PrivateAddressError';
  }
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

/**
 * A `lookup` for sockets that refuses a name pointing inside. The check is on
 * the very address the socket then uses, so a name cannot change in between.
 */
export const publicLookup =
  (policy: HostPolicy) =>
  (host: string, options: LookupOptions, callback: LookupCallback): void => {
    dnsLookup(host, { ...options, all: true }, (error, found) => {
      if (error) return callback(error, []);
      if (!policy.allowPrivate && found.some(({ address }) => !isPublicAddress(address))) {
        return callback(new PrivateAddressError(), []);
      }
      if (options.all) return callback(null, found);
      return callback(null, found[0].address, found[0].family);
    });
  };
