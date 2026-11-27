import type { IncomingMessage } from "node:http";
import { describe, expect, it } from "vitest";
import { isLoopbackHostHeader, isSameOriginRequest } from "./http";

function request(headers: Record<string, string>): IncomingMessage {
  return { headers } as unknown as IncomingMessage;
}

describe("isLoopbackHostHeader", () => {
  it("accepts loopback host names, with or without a port", () => {
    for (const host of [
      "127.0.0.1",
      "127.0.0.1:4319",
      "localhost",
      "localhost:4319",
      "LOCALHOST:4319",
      "[::1]:4319",
    ]) {
      expect(isLoopbackHostHeader(host)).toBe(true);
    }
  });

  it("rejects a missing host", () => {
    expect(isLoopbackHostHeader(undefined)).toBe(false);
    expect(isLoopbackHostHeader("")).toBe(false);
  });

  it("rejects foreign and lookalike host names", () => {
    for (const host of [
      "evil.example:4319",
      "127.0.0.1.evil.example:4319",
      "localhost.evil.example",
      "evil.example:127.0.0.1",
    ]) {
      expect(isLoopbackHostHeader(host)).toBe(false);
    }
  });
});

describe("isSameOriginRequest", () => {
  it("allows clients that send neither Sec-Fetch-Site nor Origin", () => {
    expect(isSameOriginRequest(request({}))).toBe(true);
  });

  it("trusts the fetch metadata header when present", () => {
    expect(
      isSameOriginRequest(request({ "sec-fetch-site": "same-origin" })),
    ).toBe(true);
    expect(isSameOriginRequest(request({ "sec-fetch-site": "none" }))).toBe(
      true,
    );
    expect(
      isSameOriginRequest(
        request({
          "sec-fetch-site": "cross-site",
          origin: "http://127.0.0.1:4319",
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(request({ "sec-fetch-site": "same-site" })),
    ).toBe(false);
  });

  it("accepts loopback origins, including the dev proxy port", () => {
    expect(
      isSameOriginRequest(request({ origin: "http://127.0.0.1:4319" })),
    ).toBe(true);
    expect(
      isSameOriginRequest(request({ origin: "http://127.0.0.1:4317" })),
    ).toBe(true);
    expect(isSameOriginRequest(request({ origin: "http://localhost:4389" }))).toBe(
      true,
    );
    expect(
      isSameOriginRequest(request({ origin: "http://[::1]:4319" })),
    ).toBe(true);
  });

  it("rejects foreign and opaque origins", () => {
    expect(
      isSameOriginRequest(request({ origin: "https://evil.example" })),
    ).toBe(false);
    expect(isSameOriginRequest(request({ origin: "http://127.0.0.1.evil.example" }))).toBe(
      false,
    );
    expect(isSameOriginRequest(request({ origin: "null" }))).toBe(false);
    expect(isSameOriginRequest(request({ origin: "https://localhost:4319" }))).toBe(
      false,
    );
  });
});
