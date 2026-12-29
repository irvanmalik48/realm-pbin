import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, afterEach, before, beforeEach, test } from "node:test";

const AUTH = "x-realm-client-auth";
const IP = "x-realm-client-ip";
const seen = { api: [], other: [] };
let api;
let other;
let client;

function listen(handler) {
  return new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}
const address = (server) => `http://127.0.0.1:${server.address().port}`;

before(async () => {
  other = await listen((req, res) => {
    seen.other.push(req.headers);
    res.end("other");
  });
  api = await listen((req, res) => {
    seen.api.push(req.headers);
    if (req.url === "/moved") res.writeHead(302, { location: address(other) });
    res.end("api");
  });
  process.env.API_URL = address(api);
  client = await import("../src/lib/realm-client.ts");
});

after(() => {
  api.close();
  other.close();
});

beforeEach(() => {
  process.env.PBIN_CLIENT_ID = "test-id";
  process.env.PBIN_CLIENT_SECRET = "test-value";
  seen.api.length = 0;
  seen.other.length = 0;
});

afterEach(() => {
  delete process.env.PBIN_CLIENT_ID;
  delete process.env.PBIN_CLIENT_SECRET;
});

const from = (headers) => client.getVisitorHeaders(new Headers(headers));

test("sends the visitor address and client credentials", () => {
  assert.deepEqual(from({ "x-vercel-forwarded-for": "203.0.113.7" }), {
    [IP]: "203.0.113.7",
    [AUTH]: `Basic ${btoa("test-id:test-value")}`,
  });
  assert.equal(from({ "x-real-ip": "2001:db8::1" })[IP], "2001:db8::1");
});

test("sends nothing when a setting is missing", () => {
  delete process.env.PBIN_CLIENT_SECRET;
  assert.deepEqual(from({ "x-real-ip": "203.0.113.7" }), {});
});

test("sends nothing without a valid public visitor address", () => {
  for (const ip of [
    "",
    "unknown",
    "203.0.113.7:80",
    "203.0.113.7, 203.0.113.8",
    "fe80::1%eth0",
    "127.0.0.1",
    "::1",
  ]) {
    assert.deepEqual(from({ "x-real-ip": ip }), {}, ip);
  }
});

test("ignores addresses from other headers", () => {
  assert.deepEqual(
    from({
      "x-forwarded-for": "203.0.113.7",
      "cf-connecting-ip": "203.0.113.7",
    }),
    {},
  );
});

test("adds the headers to calls to the API", async () => {
  const visitor = from({ "x-real-ip": "203.0.113.7" });
  await client.fetchForVisitor(`${address(api)}/v1`, {}, visitor);
  assert.equal(seen.api[0][IP], "203.0.113.7");
  assert.ok(seen.api[0][AUTH]);
});

test("keeps the headers away from other hosts", async () => {
  const visitor = from({ "x-real-ip": "203.0.113.7" });
  await client.fetchForVisitor(address(other), {}, visitor);
  const res = await client.fetchForVisitor(
    `${address(api)}/moved`,
    {},
    visitor,
  );
  assert.equal(await res.text(), "other");
  assert.equal(seen.other.length, 2);
  for (const headers of seen.other) {
    assert.equal(headers[IP], undefined);
    assert.equal(headers[AUTH], undefined);
  }
});

test("reads whole seconds from Retry-After", () => {
  assert.equal(client.parseRetryAfter("30"), 30);
  for (const value of [undefined, null, "", "soon", "-1", "1.5"]) {
    assert.equal(client.parseRetryAfter(value), undefined);
  }
});
