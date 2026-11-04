import type { RestrictionType } from '@ems/shared';

/** Express reports IPv4 clients as ::ffff:a.b.c.d and local clients as ::1. */
export function normalizeIp(ip: string | undefined): string | undefined {
  if (!ip) return undefined;
  if (ip === '::1') return '127.0.0.1';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

function ipv4ToNumber(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    result = result * 256 + n;
  }
  return result;
}

function inSubnet(ip: string, cidr: string): boolean {
  const [base, bitsText] = cidr.split('/');
  const bits = Number(bitsText);
  const ipNumber = ipv4ToNumber(ip);
  const baseNumber = base ? ipv4ToNumber(base) : null;
  if (ipNumber === null || baseNumber === null || !Number.isInteger(bits) || bits < 0 || bits > 32) {
    return false; // only IPv4 subnets are matched
  }
  const size = 2 ** (32 - bits);
  return Math.floor(ipNumber / size) === Math.floor(baseNumber / size);
}

/**
 * True when the address matches one of the allowed IP or subnet entries.
 * MAC entries are kept for reference only: a server cannot see a client's MAC address.
 */
export function isAddressAllowed(
  rawIp: string | undefined,
  entries: readonly { type: RestrictionType; value: string }[],
): boolean {
  const ip = normalizeIp(rawIp);
  if (!ip) return false;
  return entries.some((entry) => {
    if (entry.type === 'IP') return normalizeIp(entry.value) === ip;
    if (entry.type === 'SUBNET') return inSubnet(ip, entry.value);
    return false;
  });
}
