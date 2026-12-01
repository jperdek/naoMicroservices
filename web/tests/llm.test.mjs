import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, test } from "node:test";
import ts from "typescript";

// Compile the actual helpers without Vite or a browser, using a mocked fetch.
function moduleUrl(source) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
}

const apiSource = await readFile(new URL("../src/lib/api.ts", import.meta.url), "utf8");
const apiUrl = moduleUrl(apiSource.replace("import.meta.env.VITE_API_BASE", '""'));
const llmSource = await readFile(new URL("../src/lib/llm.ts", import.meta.url), "utf8");
const llmUrl = moduleUrl(llmSource.replace('"@/lib/api"', JSON.stringify(apiUrl)));
let moduleId = 0;
const loadLlm = () => import(`${llmUrl}#${moduleId++}`);

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("configuration refreshes after enabling or disabling AI without a page reload", async () => {
  let configured = false;
  let checks = 0;
  globalThis.fetch = async () => {
    checks++;
    return Response.json({ configured });
  };
  const llm = await loadLlm();
  assert.equal(await llm.isLlmConfigured(), false);
  assert.equal(llm.getLlmStatus(), "disabled");
  configured = true;
  assert.equal(await llm.isLlmConfigured(), true);
  assert.equal(llm.getLlmStatus(), "configured");
  configured = false;
  assert.equal(await llm.isLlmConfigured(), false);
  assert.equal(llm.getLlmStatus(), "disabled");
  assert.equal(checks, 3);
});

test("concurrent configuration checks share a request without caching its result", async () => {
  let checks = 0;
  globalThis.fetch = async () => {
    checks++;
    return Response.json({ configured: true });
  };
  const llm = await loadLlm();
  await Promise.all([llm.isLlmConfigured(), llm.isLlmConfigured()]);
  assert.equal(checks, 1);
  await llm.isLlmConfigured();
  assert.equal(checks, 2);
});

test("configuration never reports an untested provider as active", async () => {
  globalThis.fetch = async () => Response.json({ configured: true });
  const llm = await loadLlm();
  assert.equal(llm.getLlmStatus(), "checking");
  await llm.isLlmConfigured();
  assert.equal(llm.getLlmStatus(), "configured");
});

test("completion results notify badges, preserve failures across checks and allow recovery", async () => {
  let failed = false;
  globalThis.fetch = async (url) => {
    if (url === "/llm/status") return Response.json({ configured: true });
    return failed
      ? Response.json({ error: "provider unavailable" }, { status: 502 })
      : Response.json({ commands: ["wave"] });
  };
  const llm = await loadLlm();
  const updates = [];
  const unsubscribe = llm.subscribeLlmStatus(() => updates.push(llm.getLlmStatus()));
  assert.deepEqual(await llm.interpretVoiceCommands("wave"), { commands: ["wave"] });
  assert.equal(llm.getLlmStatus(), "available");
  failed = true;
  await assert.rejects(llm.interpretVoiceCommands("wave"), /502/);
  assert.equal(llm.getLlmStatus(), "unavailable");
  await llm.isLlmConfigured();
  assert.equal(llm.getLlmStatus(), "unavailable");
  failed = false;
  await llm.interpretVoiceCommands("wave");
  assert.equal(llm.getLlmStatus(), "available");
  assert.ok(updates.includes("unavailable"));
  assert.equal(updates.at(-1), "available");
  unsubscribe();
  const count = updates.length;
  await llm.isLlmConfigured();
  assert.equal(updates.length, count);
});

test("backend connection failures can recover on the next configuration check", async () => {
  globalThis.fetch = async () => { throw new Error("offline"); };
  const llm = await loadLlm();
  assert.equal(await llm.isLlmConfigured(), false);
  assert.equal(llm.getLlmStatus(), "unavailable");
  globalThis.fetch = async () => Response.json({ configured: true });
  assert.equal(await llm.isLlmConfigured(), true);
  assert.equal(llm.getLlmStatus(), "configured");
});

test("disabling AI skips completions and resets a previous successful result", async () => {
  let configured = true;
  let completions = 0;
  globalThis.fetch = async (url) => {
    if (url === "/llm/status") return Response.json({ configured });
    completions++;
    return Response.json({ calories: 1.2 });
  };
  const llm = await loadLlm();
  await llm.estimateExerciseCalories([{ angles: { HeadYaw: 0.1 } }]);
  configured = false;
  await assert.rejects(llm.estimateExerciseCalories([{ angles: { HeadYaw: 0.1 } }]), /not configured/);
  assert.equal(llm.getLlmStatus(), "disabled");
  assert.equal(completions, 1);
  configured = true;
  await llm.isLlmConfigured();
  assert.equal(llm.getLlmStatus(), "configured");
});

test("task helpers send only structured task data to their backend endpoints", async () => {
  const requests = [];
  const responses = {
    "/llm/voice-commands": { commands: ["wave"] },
    "/llm/edit-command": { pose: "crouch", frame: 2, side: "before" },
    "/llm/exercise-description": { description: "Zdvihnite ruky." },
    "/llm/calorie-estimate": { calories: 1.2 },
  };
  globalThis.fetch = async (url, options) => {
    if (url === "/llm/status") return Response.json({ configured: true });
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, undefined);
    assert.ok(Object.hasOwn(responses, url));
    requests.push({ url, body: JSON.parse(options.body) });
    return Response.json(responses[url]);
  };
  const llm = await loadLlm();
  const frames = [{ idx: 3, angles: { HeadYaw: 0.1 }, keypoints: { unused: true } }];
  assert.deepEqual(await llm.interpretVoiceCommands("zamávaj"), responses["/llm/voice-commands"]);
  assert.deepEqual(await llm.interpretEditCommand("drep pred dva", 5), responses["/llm/edit-command"]);
  assert.deepEqual(await llm.generateExerciseDescription(frames), responses["/llm/exercise-description"]);
  assert.deepEqual(await llm.estimateExerciseCalories(frames), responses["/llm/calorie-estimate"]);
  const frameData = { frames: [{ angles: { HeadYaw: 0.1 } }] };
  assert.deepEqual(requests, [
    { url: "/llm/voice-commands", body: { transcript: "zamávaj" } },
    { url: "/llm/edit-command", body: { transcript: "drep pred dva", frame_count: 5 } },
    { url: "/llm/exercise-description", body: frameData },
    { url: "/llm/calorie-estimate", body: frameData },
  ]);
  assert.equal(llm.askLlm, undefined);
});

test("voice editing retains keyword fallback when a task request fails or AI is disabled", async () => {
  const textSource = await readFile(new URL("../src/lib/text.ts", import.meta.url), "utf8");
  const textUrl = moduleUrl(textSource);
  const posesSource = await readFile(new URL("../src/lib/poses.ts", import.meta.url), "utf8");
  const posesUrl = moduleUrl(posesSource.replace('"@/lib/text"', JSON.stringify(textUrl)));
  const editSource = await readFile(new URL("../src/lib/voiceEditCommand.ts", import.meta.url), "utf8");
  const editUrl = moduleUrl(editSource
    .replace('"@/lib/llm"', JSON.stringify(`${llmUrl}#${moduleId++}`))
    .replace('"@/lib/poses"', JSON.stringify(posesUrl))
    .replace('"@/lib/text"', JSON.stringify(textUrl)));
  const { parseEditCommand } = await import(editUrl);
  let configured = true;
  let output;
  let failed = false;
  globalThis.fetch = async (url) => {
    if (url === "/llm/status") return Response.json({ configured });
    return failed
      ? Response.json({ error: "invalid model output" }, { status: 502 })
      : Response.json(output);
  };
  const expected = { pose: "crouch", frame: 2, side: "before" };
  const parse = () => parseEditCommand("drep pred snímkou dva", [{ name: "crouch" }], 3);
  output = expected;
  assert.deepEqual(await parse(), expected);
  output = { pose: null, frame: null, side: null };
  assert.deepEqual(await parse(), expected);
  failed = true;
  assert.deepEqual(await parse(), expected);
  configured = false;
  assert.deepEqual(await parse(), expected);
});
