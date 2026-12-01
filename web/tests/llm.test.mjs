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

test("completion results notify badges, preserve failures across polls and allow recovery", async () => {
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
  assert.deepEqual(await llm.askLlm("JSON", "wave"), { commands: ["wave"] });
  assert.equal(llm.getLlmStatus(), "available");
  failed = true;
  await assert.rejects(llm.askLlm("JSON", "wave"), /502/);
  assert.equal(llm.getLlmStatus(), "unavailable");
  await llm.isLlmConfigured();
  assert.equal(llm.getLlmStatus(), "unavailable");
  failed = false;
  await llm.askLlm("JSON", "wave");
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
  await llm.askLlm("JSON", "exercise");
  configured = false;
  await assert.rejects(llm.askLlm("JSON", "exercise"), /not configured/);
  assert.equal(llm.getLlmStatus(), "disabled");
  assert.equal(completions, 1);
  configured = true;
  await llm.isLlmConfigured();
  assert.equal(llm.getLlmStatus(), "configured");
});
