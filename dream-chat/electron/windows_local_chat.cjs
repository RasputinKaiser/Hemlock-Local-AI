"use strict";

const MAX_BODY = 2 * 1024 * 1024;

function runtimeEndpoint(value) {
  if (typeof value !== "string" || !/^http:\/\/127\.0\.0\.1:\d{1,5}(?:\/v1)?\/?$/.test(value)) {
    throw new Error("Configure a local HTTP runtime at 127.0.0.1 with an explicit port.");
  }
  const url = new URL(value);
  if (!url.port && !value.includes(":80")) throw new Error("Missing local runtime port.");
  return new URL("/v1/", url.origin);
}

function textMessages(messages) {
  if (!Array.isArray(messages) || !messages.length || messages.length > 64) throw new Error("Provide 1 to 64 text messages.");
  let bytes = 0;
  return messages.map((message) => {
    if (!message || !["system", "user", "assistant"].includes(message.role) || typeof message.content !== "string") {
      throw new Error("Windows local chat only accepts plain text conversation.");
    }
    bytes += Buffer.byteLength(message.content);
    if (bytes > 131072) throw new Error("Local chat input exceeds 128 KiB.");
    return { role: message.role, content: message.content };
  });
}

async function readBoundedJson(response) {
  if (!response.ok) throw new Error(`Local runtime returned HTTP ${response.status}.`);
  if (!response.body || Number(response.headers.get("content-length")) > MAX_BODY) throw new Error("Invalid local response size.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) throw new Error("Local response exceeds its limit.");
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (e) {
    await reader.cancel().catch(() => {});
    throw e;
  } finally {
    reader.releaseLock();
  }
}

function createWindowsLocalChat({ baseUrl, model, driver = "openai", fetchImpl = fetch }) {
  const endpoint = runtimeEndpoint(baseUrl);
  if (driver !== "openai" && driver !== "ollama") throw new Error("Unsupported local chat driver.");
  const ollama = driver === "ollama";
  if (typeof model !== "string" || !model.trim() || model.length > 160 || /[\u0000-\u001f]/u.test(model)) {
    throw new Error("Configure a valid local model identifier.");
  }
  const request = (fragment, options = {}) => fetchImpl(new URL(fragment, endpoint), {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(90000),
  }).then(readBoundedJson);
  async function ready() {
    const status = await request(ollama ? "/api/tags" : "models");
    const list = ollama ? status?.models : status?.data;
    return Array.isArray(list) && list.some((entry) => (ollama ? entry?.name : entry?.id) === model);
  }
  async function chat(messages, { maxTokens = 384, jsonObject = false } = {}) {
    if (!Number.isSafeInteger(maxTokens) || maxTokens < 1 || maxTokens > 2048) throw new Error("Invalid completion token limit.");
    const started = Date.now();
    const shared = { model, messages: textMessages(messages), stream: false };
    const payload = ollama
      ? { ...shared, think: false, ...(jsonObject ? { format: "json" } : {}), options: { temperature: 0, num_predict: maxTokens, num_ctx: 4096 } }
      : { ...shared, temperature: 0, max_tokens: maxTokens, ...(jsonObject ? { response_format: {type: "json_object"} } : {}), chat_template_kwargs: { enable_thinking: false } };
    const body = await request(ollama ? "/api/chat" : "chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const choice = ollama ? { message: body?.message, finish_reason: body?.done_reason } : body?.choices?.[0];
    const content = choice?.message?.content;
    const answer = typeof content === "string" ? content.replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, "") : "";
    if (!choice || choice.finish_reason === "tool_calls" || choice.message?.tool_calls || !answer.trim() || /<\/?think>/i.test(answer)) {
      throw new Error("The local runtime did not return a text reply.");
    }
    const count = (n) => Number.isSafeInteger(n) && n >= 0 ? n : null;
    return { provider: "windows-local", model, answer, elapsedMs: Date.now() - started,
      promptTokens: count(ollama ? body.prompt_eval_count : body.usage?.prompt_tokens),
      completionTokens: count(ollama ? body.eval_count : body.usage?.completion_tokens),
      finishReason: typeof choice.finish_reason==="string"?choice.finish_reason:null,
      prefillMs: ollama ? count(Math.round((body.prompt_eval_duration??NaN)/1e6)) : (Number.isFinite(body.timings?.prompt_ms)?body.timings.prompt_ms:null),
      decodeMs: ollama ? count(Math.round((body.eval_duration??NaN)/1e6)) : (Number.isFinite(body.timings?.predicted_ms)?body.timings.predicted_ms:null) };
  }
  return { ready, chat };
}

module.exports = { createWindowsLocalChat };
