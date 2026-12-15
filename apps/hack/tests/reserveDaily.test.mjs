import test from "node:test";
import assert from "node:assert/strict";
import { reserveDaily } from "../lib/reserveDaily.mjs";

test("concurrent operations cannot spend the last slot twice", async () => {
  let value;
  let version = 0;
  const store = {
    async get() {
      return value && { statusCode: 200, stream: new Response(value).body, blob: { etag: String(version) } };
    },
    async put(_key, body, opts) {
      if (value && opts.ifMatch !== String(version)) throw Error("precondition");
      value = body;
      version++;
    },
  };
  const run = now => reserveDaily("test", "2", "fixture", store, now);
  assert.equal(await run(0), true);
  assert.deepEqual((await Promise.all([run(0), run(0)])).sort(), [false, true]);
  assert.equal(await run(86400000), true);
  assert.equal(await reserveDaily("test", "bad", "fixture", store), false);
  assert.equal(await reserveDaily("test", "2", "fixture", { get: async () => { throw Error("offline"); } }), false);
});
