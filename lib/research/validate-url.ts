import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

/** Reasons a URL is refused for server-side fetching. */
export class UnsafeUrlError extends Error {
  constructor(readonly reason: string) {
    super(`Refused to fetch: ${reason}`);
    this.name = "UnsafeUrlError";
  }
}

// Private, loopback, link-local, shared, documentation, multicast, and reserved ranges.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
  ["2001:db8::", 32],
  ["2001::", 32], // Teredo
  ["2002::", 16], // 6to4 (can embed private IPv4)
  ["100::", 64],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

/** Extracts an IPv4 address embedded in IPv4-mapped/compatible or NAT64 IPv6. */
function embeddedIpv4(ip: string): string | undefined {
  const m = ip.toLowerCase().match(/^(?:::ffff:|::|64:ff9b::)(?:0:)?((?:\d{1,3}\.){3}\d{1,3})$/);
  if (m) return m[1];
  const hex = ip.toLowerCase().match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const a = parseInt(hex[1], 16);
    const b = parseInt(hex[2], 16);
    return `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;
  }
  return undefined;
}

export function isBlockedIp(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, "").split("%")[0];
  const family = isIP(bare);
  if (family === 4) return blocked.check(bare, "ipv4");
  if (family === 6) {
    const v4 = embeddedIpv4(bare);
    if (v4) return blocked.check(v4, "ipv4");
    if (/^::ffff:/i.test(bare)) return true; // unrecognized mapped form: refuse
    return blocked.check(bare, "ipv6");
  }
  return true; // not an IP at all: refuse rather than guess
}

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home", ".corp", ".arpa"];

/** Static checks that need no network: scheme, credentials, port, hostname shape, literal IPs. */
export function checkUrlShape(value: string | URL): URL {
  let url: URL;
  try {
    url = typeof value === "string" ? new URL(value) : new URL(value.toString());
  } catch {
    throw new UnsafeUrlError("not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError("only http and https are allowed");
  if (url.username || url.password) throw new UnsafeUrlError("URLs with credentials are not allowed");
  if (url.port && url.port !== "80" && url.port !== "443") throw new UnsafeUrlError("non-standard ports are not allowed");

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new UnsafeUrlError("private or reserved IP address");
    return url;
  }
  if (host === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new UnsafeUrlError("local or internal hostname");
  }
  if (!host.includes(".")) throw new UnsafeUrlError("single-label hostnames are not allowed");
  return url;
}

export type Resolver = (hostname: string) => Promise<string[]>;

export const systemResolver: Resolver = async (hostname) =>
  (await lookup(hostname, { all: true, verbatim: true })).map((a) => a.address);

/**
 * Full pre-fetch validation: static checks plus DNS resolution. Every
 * resolved address must be public. Call again for every redirect hop.
 */
export async function validateUrlForFetch(value: string | URL, resolve: Resolver = systemResolver): Promise<URL> {
  const url = checkUrlShape(value);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return url;
  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    throw new UnsafeUrlError("hostname could not be resolved");
  }
  if (addresses.length === 0) throw new UnsafeUrlError("hostname did not resolve");
  if (addresses.some(isBlockedIp)) throw new UnsafeUrlError("hostname resolves to a private or reserved address");
  return url;
}
