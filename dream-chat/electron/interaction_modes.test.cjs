const assert = require("node:assert/strict");
const test = require("node:test");
const { classifyIntent, hasBuildHandoff, resolveInteraction } = require("./interaction_modes.cjs");

test("visual ideation stays conversational until a build handoff", () => {
  assert.equal(hasBuildHandoff("I want an animation that feels like fog over a garden."), false);
  assert.equal(resolveInteraction({ text: "I want an animation that feels like fog over a garden." }).interactionMode, "explore");
  assert.equal(resolveInteraction({ text: "I want an animation that feels like fog over a garden." }).intent, "conversation");
  assert.equal(resolveInteraction({ text: "Build this as an animation." }).interactionMode, "build");
  assert.equal(classifyIntent("Build this as an animation.", "build"), "coding");
});

test("an explicit interaction mode wins over ambiguous words", () => {
  assert.deepEqual(resolveInteraction({ text: "Create a beautiful page concept", interactionMode: "explore" }), { text: "Create a beautiful page concept", interactionMode: "explore", intent: "conversation" });
  assert.equal(resolveInteraction({ text: "Make the draft", interactionMode: "build" }).intent, "coding");
  assert.equal(resolveInteraction({ text: "Improve the next coding task", interactionMode: "explore" }).intent, "improve");
  assert.equal(resolveInteraction({ text: "Implement this plan" }).interactionMode, "build");
});

test("recognizes natural build requests with a new artifact or app", () => {
  assert.equal(resolveInteraction({ text: "Build a new unique interactive animation artifact called Orbit No. 7." }).interactionMode, "build");
  assert.equal(resolveInteraction({ text: "Build an actual webapp for exploring the archive." }).interactionMode, "build");
  assert.equal(resolveInteraction({ text: "Create the website draft now." }).interactionMode, "build");
  assert.equal(classifyIntent("Build a new unique interactive animation artifact.", "build"), "coding");
});

test("does not treat visual ideation without a build handoff as a task", () => {
  assert.equal(resolveInteraction({ text: "I have an idea for a new interactive animation artifact: a brass planetarium with a slow eclipse." }).interactionMode, "explore");
  assert.equal(resolveInteraction({ text: "Could you create a visual concept for an animation?" }).interactionMode, "explore");
});

test("recognizes world physics requests as experiment intent", () => {
  assert.equal(resolveInteraction({ text: "Run a projectile experiment with a 45 degree launch" }).intent, "experiment");
  assert.equal(resolveInteraction({ text: "Simulate a pendulum and compare the period" }).intent, "experiment");
  assert.equal(resolveInteraction({ text: "Drop something in the understory world" }).intent, "experiment");
  assert.equal(resolveInteraction({ text: "Tell me about hemlock trees" }).intent, "conversation");
});

test("recognizes performance and agenticness requests as improve intent", () => {
  assert.equal(resolveInteraction({ text: "Make Maple-Preview run faster on HemlockOS" }).intent, "improve");
  assert.equal(resolveInteraction({ text: "Optimize the inference speed" }).intent, "improve");
  assert.equal(resolveInteraction({ text: "Improve agenticness and autonomy" }).intent, "improve");
  assert.equal(resolveInteraction({ text: "Speed up the agent loop" }).intent, "improve");
  assert.equal(resolveInteraction({ text: "Be more proactive about opportunities" }).intent, "improve");
  assert.equal(resolveInteraction({ text: "Tell me about hemlock trees" }).intent, "conversation");
});

test("recognizes recover intent for rollback, undo, restore, recover, revert, and cancel", () => {
  assert.equal(resolveInteraction({ text: "Rollback the last coding change set" }).intent, "recover");
  assert.equal(resolveInteraction({ text: "Roll back the applied change" }).intent, "recover");
  assert.equal(resolveInteraction({ text: "Undo the previous edit" }).intent, "recover");
  assert.equal(resolveInteraction({ text: "Restore the earlier checkpoint" }).intent, "recover");
  assert.equal(resolveInteraction({ text: "Recover the cancelled task state" }).intent, "recover");
  assert.equal(resolveInteraction({ text: "Revert that patch" }).intent, "recover");
  assert.equal(resolveInteraction({ text: "Cancel the in-flight operation" }).intent, "recover");
  assert.equal(resolveInteraction({ text: "Tell me about hemlock trees" }).intent, "conversation");
});

test("recognizes review intent for diff, review, audit, receipt, and comparing changes", () => {
  assert.equal(resolveInteraction({ text: "Show the git diff" }).intent, "review");
  assert.equal(resolveInteraction({ text: "Check the diff before finishing" }).intent, "review");
  assert.equal(resolveInteraction({ text: "Review the pending changes" }).intent, "review");
  assert.equal(resolveInteraction({ text: "Audit the latest run" }).intent, "review");
  assert.equal(resolveInteraction({ text: "Inspect the latest receipt" }).intent, "review");
  assert.equal(resolveInteraction({ text: "Compare changes against the base" }).intent, "review");
  assert.equal(resolveInteraction({ text: "Inspect the repo structure" }).intent, "inspect");
});

test("recognizes world intent for markers/monuments/signs and world/grove state without physics keywords", () => {
  assert.equal(resolveInteraction({ text: "Place a marker near the ridge" }).intent, "world");
  assert.equal(resolveInteraction({ text: "Place a monument in the grove" }).intent, "world");
  assert.equal(resolveInteraction({ text: "Put up a wooden sign at x=2 z=3" }).intent, "world");
  assert.equal(resolveInteraction({ text: "Read the world state" }).intent, "world");
  assert.equal(resolveInteraction({ text: "Check the grove state" }).intent, "world");
  assert.equal(resolveInteraction({ text: "Show grove markers" }).intent, "world");
  assert.equal(resolveInteraction({ text: "Run a pendulum experiment in the world" }).intent, "experiment");
  assert.equal(resolveInteraction({ text: "Tell me about an old grove of trees" }).intent, "conversation");
});

test("recognizes artifact intent outside build mode and keeps build mode as coding", () => {
  assert.equal(resolveInteraction({ text: "Inspect the artifact" }).intent, "artifact");
  assert.equal(resolveInteraction({ text: "Compare artifact revisions 1 and 2" }).intent, "artifact");
  assert.equal(resolveInteraction({ text: "Preview the latest artifact" }).intent, "artifact");
  assert.equal(resolveInteraction({ text: "Restore the artifact to revision 1" }).intent, "artifact");
  assert.equal(resolveInteraction({ text: "Repair the broken artifact" }).intent, "artifact");
  assert.equal(resolveInteraction({ text: "Check the artifact preview" }).intent, "artifact");
  assert.equal(classifyIntent("Inspect the artifact", "build"), "coding");
  assert.equal(resolveInteraction({ text: "Build a new artifact called Dawn." }).intent, "coding");
});

test("exports SUPPORTED_INTENTS taxonomy covering all classified intents", () => {
  const { SUPPORTED_INTENTS } = require("./interaction_modes.cjs");
  for (const intent of ["coding", "verify", "artifact", "recover", "review", "experiment", "world", "improve", "inspect", "memory", "conversation"]) {
    assert.equal(SUPPORTED_INTENTS.includes(intent), true, `missing intent ${intent}`);
  }
});
