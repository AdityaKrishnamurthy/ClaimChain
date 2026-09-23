import { describe, expect, it, vi } from "vitest";
import { FetchFailedError, safeFetch } from "@/lib/research/safe-fetch";
import { isBlockedIp, UnsafeUrlError, validateUrlForFetch, type Resolver } from "@/lib/research/validate-url";

const publicDns: Resolver = async () => ["93.184.216.34"];
const dnsMap =
  (map: Record<string, string[]>): Resolver =>
  async (host) =>
    map[host] ?? ["93.184.216.34"];

const html = (body: string, headers: Record<string, string> = {}) =>
  new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...headers } });
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

describe("isBlockedIp", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "::",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::10.0.0.1",
    "not-an-ip",
  ])("blocks %s", (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });

  it.each(["93.184.216.34", "8.8.8.8", "2606:4700:4700::1111"])("allows %s", (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });
});

describe("validateUrlForFetch (T13)", () => {
  it.each([
    "http://localhost/admin",
    "http://127.0.0.1/",
    "http://2130706433/", // decimal 127.0.0.1
    "http://0x7f.1/", // hex shorthand
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/",
    "http://printer.local/",
    "http://metadata.google.internal/",
    "http://intranet/",
    "https://example.com:8443/",
    "https://user:pass@example.com/",
    "file:///etc/passwd",
    "ftp://example.com/",
    "javascript:alert(1)",
    "not a url",
  ])("rejects %s", async (url) => {
    await expect(validateUrlForFetch(url, publicDns)).rejects.toBeInstanceOf(UnsafeUrlError);
  });

  it("rejects public-looking hostnames that resolve to private addresses", async () => {
    await expect(validateUrlForFetch("https://sneaky.example.com/", async () => ["93.184.216.34", "10.0.0.7"])).rejects.toThrow(
      /private or reserved/,
    );
  });

  it("rejects unresolvable hosts", async () => {
    await expect(
      validateUrlForFetch("https://nope.example.com/", async () => {
        throw new Error("ENOTFOUND");
      }),
    ).rejects.toThrow(/could not be resolved/);
  });

  it("allows public URLs", async () => {
    await expect(validateUrlForFetch("https://example.com/page", publicDns)).resolves.toBeInstanceOf(URL);
  });
});

describe("safeFetch", () => {
  it("never calls fetch for an unsafe URL", async () => {
    const fetchImpl = vi.fn();
    await expect(safeFetch("http://127.0.0.1/", { fetchImpl, resolve: publicDns })).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a redirect to a private IP before following it (T14)", async () => {
    const fetchImpl = vi.fn(async () => redirect("http://169.254.169.254/latest/meta-data/"));
    await expect(safeFetch("https://example.com/a", { fetchImpl, resolve: publicDns })).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects a redirect to a hostname that resolves privately (T14)", async () => {
    const fetchImpl = vi.fn(async () => redirect("https://rebind.example.com/x"));
    const resolve = dnsMap({ "rebind.example.com": ["192.168.0.10"] });
    await expect(safeFetch("https://example.com/a", { fetchImpl, resolve })).rejects.toThrow(/private or reserved/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("follows safe relative redirects and returns sanitized text", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(redirect("/final"))
      .mockResolvedValueOnce(html("<html><script>x()</script><p>Hello &amp; welcome</p></html>"));
    const page = await safeFetch("https://example.com/start", { fetchImpl, resolve: publicDns });
    expect(page).toEqual({ finalUrl: "https://example.com/final", text: "Hello & welcome" });
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it("stops after too many redirects", async () => {
    const fetchImpl = vi.fn(async () => redirect("https://example.com/loop"));
    await expect(safeFetch("https://example.com/loop", { fetchImpl, resolve: publicDns, maxRedirects: 2 })).rejects.toMatchObject({
      reason: "redirects",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("rejects non-text content types", async () => {
    const fetchImpl = vi.fn(async () => new Response("%PDF", { headers: { "content-type": "application/pdf" } }));
    await expect(safeFetch("https://example.com/a.pdf", { fetchImpl, resolve: publicDns })).rejects.toMatchObject({
      reason: "content_type",
    });
  });

  it("rejects oversized responses by declared length and while streaming", async () => {
    const declared = vi.fn(async () => html("small", { "content-length": "999999999" }));
    await expect(safeFetch("https://example.com/", { fetchImpl: declared, resolve: publicDns })).rejects.toMatchObject({
      reason: "too_large",
    });
    const streamed = vi.fn(async () => html("x".repeat(5_000)));
    await expect(
      safeFetch("https://example.com/", { fetchImpl: streamed, resolve: publicDns, maxBytes: 1_000 }),
    ).rejects.toBeInstanceOf(FetchFailedError);
  });

  it("rejects HTTP errors", async () => {
    const fetchImpl = vi.fn(async () => new Response("nope", { status: 403, headers: { "content-type": "text/html" } }));
    await expect(safeFetch("https://example.com/", { fetchImpl, resolve: publicDns })).rejects.toMatchObject({ reason: "http_error" });
  });
});
