"use strict";
const readline = require("node:readline/promises");
const { createWindowsLocalChat } = require("./windows_local_chat.cjs");

async function main() {
  const lane = createWindowsLocalChat({
    baseUrl: process.env.HEMLOCK_WINDOWS_URL,
    model: process.env.HEMLOCK_WINDOWS_MODEL,
    driver: process.env.HEMLOCK_WINDOWS_DRIVER || "ollama",
  });
  if (!await lane.ready()) throw new Error("The configured model is not available in the Cedar runtime.");
  console.log("HEMLOCK | WINDOWS LOCAL CHAT");
  console.log("Plain chat only. No tools, file access, training or cloud fallback.");
  console.log("Type /exit to close. Type /clear to discard chat context.");
  const input = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  let history = [];
  try {
    while (true) {
      const value = (await input.question("\nYou: ")).trim();
      if (value.toLowerCase() === "/exit") break;
      if (value.toLowerCase() === "/clear") { history = []; console.log("Chat context cleared."); continue; }
      if (!value) continue;
      if (value.length > 8000) { console.warn("Keep each message under 8,000 characters."); continue; }
      try {
        const query = [...history, { role: "user", content: value }];
        console.log("Running locally…");
        const answer = await lane.chat(query, { maxTokens: 512 });
        console.log(`\nHemlock: ${answer.answer}`);
        console.log(`[Windows local | ${answer.completionTokens ?? "unreported"} output tokens]`);
        history = [...query, { role: "assistant", content: answer.answer }].slice(-12);
      } catch (e) { console.warn(`Local chat: ${e.message}`); }
    }
  } finally { input.close(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
