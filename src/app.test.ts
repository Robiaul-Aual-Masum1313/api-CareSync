import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "./app.js";

test("health endpoint and missing routes", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}`;
  const response = await fetch(url + "/api/health");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "ok");
  assert.equal((await fetch(url + "/missing")).status, 404);
});
