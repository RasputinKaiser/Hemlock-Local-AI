"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createWindowsLocalChat } = require("./windows_local_chat.cjs");

test("local chat uses exact model, strips non-text metadata, never calls model tools", async (t) => {
  let request;
  const server = http.createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/v1/models") return res.end(JSON.stringify({ data: [{ id: "qwen" }] }));
    let body = "";
    req.on("data", (chunk) => body += chunk);
    req.on("end", () => {
      request = JSON.parse(body);
      res.end(JSON.stringify({ choices: [{ message: { content: "ready" }, finish_reason: "stop" }], usage: { completion_tokens: 1 } }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const lane = createWindowsLocalChat({ baseUrl: `http://127.0.0.1:${server.address().port}`, model: "qwen" });
  assert.equal(await lane.ready(), true);
  const reply = await lane.chat([{ role: "user", content: "Hello", linkedFile: "private.log" }]);
  assert.equal(reply.provider, "windows-local");
  assert.equal(reply.answer, "ready");
  assert.deepEqual(request.messages, [{ role: "user", content: "Hello" }]);
  assert.equal(request.model, "qwen");
  assert.equal(request.tools, undefined);
});

test("reject external endpoints, redirects, unknown roles, and tool calls", async () => {
  for (const baseUrl of ["http://example.com:8080", "http://127.0.0.1:8080@elsewhere.com", "http://127.0.0.1:8080/api", "http://127.0.0.1:8080?x=1"]) {
    assert.throws(() => createWindowsLocalChat({ baseUrl, model: "qwen" }), /local HTTP/);
  }
  const lane = createWindowsLocalChat({ baseUrl: "http://127.0.0.1:8080/v1", model: "qwen",
    fetchImpl: async (_u, options) => { assert.equal(options.redirect, "error");
      return Response.json({ choices: [{ finish_reason: "tool_calls", message: { tool_calls: [{}] } }] }); } });
  await assert.rejects(lane.chat([{ role: "tool", content: "x" }]), /plain text/);
  await assert.rejects(lane.chat([{ role: "user", content: "x" }]), /text reply/);
});

test("Ollama driver requests think=false and rejects unfinished reasoning", async () => {
  let reply = { message: { content: "A plain answer." }, eval_count: 3 };
  const lane = createWindowsLocalChat({ baseUrl: "http://127.0.0.1:18687", model: "qwen", driver: "ollama",
    fetchImpl: async (url, options) => {
      if (url.pathname === "/api/tags") return Response.json({ models: [{ name: "qwen" }] });
      assert.equal(url.pathname, "/api/chat");
      assert.equal(JSON.parse(options.body).think, false);
      return Response.json(reply);
    } });
  assert.equal(await lane.ready(), true);
  const messages = [{ role: "user", content: "Hello" }];
  assert.equal((await lane.chat(messages)).answer, "A plain answer.");
  reply = { message: { content: "<think>unfinished" }, done_reason: "length" };
  await assert.rejects(lane.chat(messages), /text reply/);
});
