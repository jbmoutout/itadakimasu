import dns from "node:dns";
import net from "node:net";
import { Agent, buildConnector, fetch } from "undici";

/**
 * fetch() that only connects to public internet addresses, for URLs users
 * give us. The check is made on the address actually connected to, so it also
 * covers redirects and hostnames that resolve to an internal address.
 */
const internal = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  internal.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["::", 127], // unspecified and loopback
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  internal.addSubnet(address, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  return family !== 0 && !internal.check(address, family === 6 ? "ipv6" : "ipv4");
}

const refused = (host: string) => new Error(`Not a public address: ${host}`);

const lookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(refused(hostname), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

const connect = buildConnector({ lookup });
const dispatcher = new Agent({
  connect(options, callback) {
    // Literal addresses never go through lookup.
    const host = options.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && !isPublicAddress(host)) return callback(refused(host), null);
    connect(options, callback);
  },
});

export function publicFetch(
  url: string,
  init: { headers?: Record<string, string>; signal?: AbortSignal } = {},
) {
  return fetch(url, { ...init, dispatcher });
}
