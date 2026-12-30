import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isPublicAddress, publicFetch } from "./public-fetch";

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "172.15.0.1", "172.32.0.1", "104.18.0.1", "2606:4700::1111"])(
    "public: %s",
    (address) => expect(isPublicAddress(address)).toBe(true),
  );

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "255.255.255.255",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:a9fe:a9fe",
    "not an address",
  ])("internal: %s", (address) => expect(isPublicAddress(address)).toBe(false));
});

describe("publicFetch", () => {
  let hits = 0;
  let port = 0;
  const server = http.createServer((_, response) => {
    hits++;
    response.end("secret");
  });
  beforeAll(
    () =>
      new Promise<void>((resolve) =>
        server.listen(0, () => {
          port = (server.address() as AddressInfo).port;
          resolve();
        }),
      ),
  );
  afterAll(() => void server.close());

  // Same server by name, by address, and in the spellings URL parsing normalises.
  it.each(["localhost", "127.0.0.1", "[::1]", "2130706433", "0x7f.1", "[::ffff:127.0.0.1]"])(
    "never connects to http://%s",
    async (host) => {
      const error = await publicFetch(`http://${host}:${port}/`).catch((e) => e);
      expect(String(error.cause)).toContain("Not a public address");
      expect(hits).toBe(0);
    },
  );
});
