const BUILD_HANDOFF_PATTERN = /\b(?:build\s+(?:(?:this|that|the|a|an|my)\s+)?(?:new\s+)?(?:[\w-]+\s+){0,4}(?:artifact|animation|app|webapp|website|site|page|draft|working\s+version|prototype|component|feature|code)|build\s+(?:this|that|the)|implement\s+(?:this|the|that)|fix\s+(?:this|the|that)\s+(?:bug|issue|error|code)|refactor\s+(?:this|the|that)|write\s+(?:the\s+)?code|make\s+(?:the\s+)?(?:artifact|draft|working\s+version|app|site|website|animation)|create\s+(?:the|an?|my)\s+(?:artifact|draft|working\s+version|app|site|website|animation)|open\s+(?:a\s+)?working\s+version|turn\s+this\s+into\s+(?:an\s+)?(?:artifact|animation|site|app|page)|ship\s+(?:the\s+)?(?:draft|artifact|app|site|website))\b/i;

const VERIFY_STRONG_PATTERN = /\b(?:verify|test|tests|lint|prove|run\s+(?:the\s+)?build)\b/;
const VERIFY_CHECK_PATTERN = /\bcheck\b/;
const ARTIFACT_INTENT_PATTERN = /\b(?:(?:inspect|compare|preview|restore|repair|freeze|export|check)\s+(?:the\s+|this\s+|that\s+|last\s+|latest\s+|my\s+)?(?:[\w-]+\s+){0,2}artifact|artifact\s+(?:inspect|compare|preview|restore|repair|freeze|export|revision|status))\b/;
const RECOVER_INTENT_PATTERN = /\b(?:rollback|roll\s+back|undo|revert|recover|restore|cancel(?:ed|led|ling|lation)?)\b/;
const REVIEW_INTENT_PATTERN = /\b(?:git\s+diff|diff|review|audit|receipts?|compare\s+(?:the\s+|these\s+|those\s+|my\s+|recent\s+)?changes)\b/;
const EXPERIMENT_INTENT_PATTERN = /\b(?:experiment|physics|simulate|simulation|projectile|pendulum|orbit|gravity|spring|collision|terminal\s+velocity|understory\s+world)\b/;
const WORLD_INTENT_PATTERN = /\b(?:(?:place|add|put(?:\s+up)?|plant|set)\s+(?:a\s+|an\s+|the\s+)?(?:[\w-]+\s+){0,2}(?:marker|monument|sign)|(?:world|grove)\s+(?:state|status|markers?|monuments?|signs?|map|layout)|(?:read|show|check|inspect|get|list)\s+(?:the\s+|current\s+)?(?:world|grove)(?:\s+(?:state|status|markers?|monuments?|signs?))?)\b/;
const IMPROVE_INTENT_PATTERN = /\b(?:improve(?:ment|ments)?|self.?improve|sips|train|dream|learn|optimize|faster|speed.?up|performance|efficient|agentic|autonomous|proactive)\b/;
const INSPECT_INTENT_PATTERN = /\b(?:inspect|map|repo|files|codebase|status)\b/;
const MEMORY_INTENT_PATTERN = /\b(?:remember|memory|recall|lesson)\b/;

const SUPPORTED_INTENTS = Object.freeze([
  "coding",
  "verify",
  "artifact",
  "recover",
  "review",
  "experiment",
  "world",
  "improve",
  "inspect",
  "memory",
  "conversation",
]);

function hasBuildHandoff(text) {
  return BUILD_HANDOFF_PATTERN.test(String(text || ""));
}

function normalizeInteractionMode(value, text = "") {
  if (value === "build" || value === "explore") return value;
  return hasBuildHandoff(text) ? "build" : "explore";
}

function classifyIntent(text, interactionMode = null) {
  const value = String(text || "").toLowerCase();
  if (interactionMode === "build") return "coding";
  if (VERIFY_STRONG_PATTERN.test(value)) return "verify";
  if (ARTIFACT_INTENT_PATTERN.test(value)) return "artifact";
  if (RECOVER_INTENT_PATTERN.test(value)) return "recover";
  if (EXPERIMENT_INTENT_PATTERN.test(value)) return "experiment";
  if (WORLD_INTENT_PATTERN.test(value)) return "world";
  if (IMPROVE_INTENT_PATTERN.test(value)) return "improve";
  if (REVIEW_INTENT_PATTERN.test(value)) return "review";
  if (VERIFY_CHECK_PATTERN.test(value)) return "verify";
  if (INSPECT_INTENT_PATTERN.test(value)) return "inspect";
  if (MEMORY_INTENT_PATTERN.test(value)) return "memory";
  if (interactionMode === "explore") return "conversation";
  return "conversation";
}

function resolveInteraction(payload = {}) {
  const text = String(payload.text || payload.objective || "").trim();
  const interactionMode = normalizeInteractionMode(payload.interactionMode, text);
  const intent = payload.intent || classifyIntent(text, interactionMode);
  return { text, interactionMode, intent };
}

module.exports = {
  BUILD_HANDOFF_PATTERN,
  SUPPORTED_INTENTS,
  ARTIFACT_INTENT_PATTERN,
  RECOVER_INTENT_PATTERN,
  REVIEW_INTENT_PATTERN,
  WORLD_INTENT_PATTERN,
  hasBuildHandoff,
  normalizeInteractionMode,
  classifyIntent,
  resolveInteraction,
};
