import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BodyTooLargeError,
  isCrossSite,
  readLimitedBody,
} from "../src/lib/request-body.ts";

function post(body, headers = {}) {
  return new Request("http://localhost/", {
    method: "POST",
    body,
    headers,
    duplex: "half",
  });
}

test("reads a body within the limit", async () => {
  const body = await readLimitedBody(post('{"a":1}'), 100);
  assert.deepEqual(await body.json(), { a: 1 });
});

test("keeps form data readable", async () => {
  const form = new FormData();
  form.set("c", "hello");
  const body = await readLimitedBody(post(form), 1000);
  assert.equal((await body.formData()).get("c"), "hello");
});

test("rejects a body over the limit", async () => {
  await assert.rejects(readLimitedBody(post("x".repeat(101)), 100), {
    constructor: BodyTooLargeError,
  });
});

test("stops reading a stream at the limit", async () => {
  let chunks = 0;
  const stream = new ReadableStream({
    pull(controller) {
      chunks += 1;
      if (chunks > 1000) controller.close();
      else controller.enqueue(new Uint8Array(10));
    },
  });
  await assert.rejects(readLimitedBody(post(stream), 100), BodyTooLargeError);
  assert.ok(chunks < 100);
});

test("recognizes requests from other sites", () => {
  assert.equal(isCrossSite(post("", { "sec-fetch-site": "cross-site" })), true);
  assert.equal(
    isCrossSite(post("", { "sec-fetch-site": "same-origin" })),
    false,
  );
  assert.equal(isCrossSite(post("")), false);
});
