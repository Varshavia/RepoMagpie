import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeFetch, recordedHub, type Call } from "./fixtures/fake-fetch.ts";
import { cardSentence, fetchHub, licenseOf } from "./huggingface.ts";

// Recorded Hub responses (fixtures/huggingface/hub.json); no test touches the network.
const HUB = recordedHub();

test("a model: the Hub's id, url, licence, topics, the four Hub fields and the card's first sentence", async () => {
  const calls: Call[] = [];
  const r = await fetchHub("pkg:huggingface/openai-community/gpt2", { fetch: fakeFetch(HUB, calls) });
  assert.ok(r.ok);
  assert.equal(r.purl, "pkg:huggingface/openai-community/gpt2");
  const { name, url, license, topics, hub, description, kind } = { ...r.metadata, kind: undefined };
  assert.deepEqual({ name, url, license, hub, description, kind }, {
    name: "openai-community/gpt2",
    url: "https://huggingface.co/openai-community/gpt2",
    license: "MIT",
    hub: { task: "text-generation", downloads: 30598102, likes: 3774, modified: "2024-02-19" },
    description: "Pretrained model on English language using a causal language modeling (CLM) objective.",
    kind: undefined,
  });
  // Plain tags only: no license:, region:, doi: or deploy: tags, no deployment flags, no weight
  // formats (tf, jax, rust, …), no language codes.
  assert.deepEqual(topics, ["transformers", "pytorch", "onnx", "gpt2", "text-generation", "exbert"]);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(calls.map((c) => c.url), [
    "https://huggingface.co/api/models/openai-community/gpt2",
    "https://huggingface.co/openai-community/gpt2/resolve/607a30d783dfa663caf39e06633721c8d4cfcd7e/README.md",
  ]);
  assert.match(calls[0].headers["User-Agent"], /^repomagpie\//);
  assert.equal(calls[0].headers.Authorization, undefined);
});

test("a short or lowercase id becomes the Hub's canonical one", async () => {
  const short = await fetchHub("pkg:huggingface/gpt2", { fetch: fakeFetch(HUB) });
  assert.ok(short.ok);
  assert.equal(short.purl, "pkg:huggingface/openai-community/gpt2");
  const lower = await fetchHub("pkg:huggingface/meta-llama/llama-3.1-8b", { fetch: fakeFetch(HUB) });
  assert.ok(lower.ok);
  assert.equal(lower.purl, "pkg:huggingface/meta-llama/Llama-3.1-8B");
});

test("a dataset: its own API, ?type=dataset kept, the task category as task and topic, other licence as unknown", async () => {
  const calls: Call[] = [];
  const r = await fetchHub("pkg:huggingface/stanfordnlp/imdb?type=dataset", { fetch: fakeFetch(HUB, calls) });
  assert.ok(r.ok);
  assert.equal(r.purl, "pkg:huggingface/stanfordnlp/imdb?type=dataset");
  assert.equal(r.metadata.url, "https://huggingface.co/datasets/stanfordnlp/imdb");
  assert.equal(r.metadata.license, "unknown");
  assert.deepEqual(r.metadata.topics, ["text-classification"]);
  assert.deepEqual(r.metadata.hub, { task: "text-classification", downloads: 154570, likes: 550, modified: "2024-01-04" });
  assert.equal(r.metadata.description, "Large Movie Review Dataset.");
  assert.deepEqual(calls.map((c) => new URL(c.url).pathname), ["/api/datasets/stanfordnlp/imdb", "/datasets/stanfordnlp/imdb/resolve/e6281661ce1c48d982bc483cf8a173c1bbeb5d31/README.md"]);
});

test("a gated model: the metadata, and a warning that its card needs HF_TOKEN with access", async () => {
  const refused = () => new Response(JSON.stringify({ error: "Access to model meta-llama/Llama-3.1-8B is restricted." }), { status: 401 });
  const r = await fetchHub("pkg:huggingface/meta-llama/Llama-3.1-8B", { fetch: fakeFetch(HUB, [], (path) => (path.includes("/resolve/") ? refused() : undefined)) });
  assert.ok(r.ok);
  assert.equal(r.metadata.license, "llama3.1");
  assert.deepEqual(r.metadata.topics, ["transformers", "llama", "text-generation", "facebook", "meta", "pytorch", "llama-3"]);
  assert.equal(r.metadata.description, null);
  assert.deepEqual(r.warnings, ['Couldn\'t read the model card: it is gated, and it needs HF_TOKEN with access. "What it does" was left empty.']);
});

test("HF_TOKEN goes in the Authorization header only, and never into a message", async () => {
  const calls: Call[] = [];
  const token = "hf_secretsecretsecret";
  const r = await fetchHub("pkg:huggingface/meta-llama/Llama-3.1-8B", { fetch: fakeFetch(HUB, calls, (path) => (path.includes("/resolve/") ? new Response("", { status: 403 }) : undefined)), token });
  assert.ok(r.ok);
  assert.ok(calls.every((c) => c.headers.Authorization === `Bearer ${token}` && !c.url.includes(token)));
  assert.deepEqual(r.warnings, ['Couldn\'t read the model card: it is gated, and your HF_TOKEN hasn\'t been given access. "What it does" was left empty.']);
  const missing = await fetchHub("pkg:huggingface/nobody/nothing", { fetch: fakeFetch(HUB, []), token });
  assert.ok(!missing.ok && !missing.problem.message.includes(token));
});

test("a repository the Hub doesn't have: 401 without a token (the Hub's answer), 404 with one", async () => {
  const anonymous = await fetchHub("pkg:huggingface/nobody/nothing", { fetch: fakeFetch(HUB, [], () => new Response('{"error":"Invalid username or password."}', { status: 401 })) });
  assert.deepEqual(anonymous, { ok: false, problem: { kind: "not-found", message: "Hugging Face has no model nobody/nothing, or it is private or gated. Set HF_TOKEN to a token that can see it." } });
  const withToken = await fetchHub("pkg:huggingface/nobody/nothing?type=dataset", { fetch: fakeFetch(HUB), token: "hf_x" });
  assert.deepEqual(withToken, { ok: false, problem: { kind: "not-found", message: "Hugging Face has no dataset nobody/nothing, or your HF_TOKEN can't see it." } });
  const badToken = await fetchHub("pkg:huggingface/openai-community/gpt2", { fetch: fakeFetch(HUB, [], () => new Response("", { status: 401 })), token: "hf_x" });
  assert.equal(!badToken.ok && badToken.problem.kind, "auth");
});

test("the rate limit: when it lets requests through again, from the RateLimit header", async () => {
  const limited = (headers: Record<string, string>) => fakeFetch(HUB, [], () => new Response("", { status: 429, headers }));
  const now = () => Date.UTC(2026, 11, 3, 10, 0, 0);
  const soon = await fetchHub("pkg:huggingface/openai-community/gpt2", { fetch: limited({ RateLimit: '"api";r=0;t=55' }), now });
  assert.deepEqual(soon, { ok: false, problem: { kind: "rate-limit", message: "Hugging Face's rate limit is used up; try again in 55 seconds. Set HF_TOKEN to raise it.", reset: "2026-12-03T10:00:55.000Z" } });
  const later = await fetchHub("pkg:huggingface/openai-community/gpt2", { fetch: limited({ RateLimit: '"api";r=0;t=240' }), now, token: "hf_x" });
  assert.equal(!later.ok && later.problem.message, "Hugging Face's rate limit is used up until 10:04 UTC.");
  const unknown = await fetchHub("pkg:huggingface/openai-community/gpt2", { fetch: limited({}), now });
  assert.equal(!unknown.ok && unknown.problem.message, "Hugging Face's rate limit is used up; try again in a few minutes. Set HF_TOKEN to raise it.");
});

test("offline and a timeout say so, as GitHub's do", async () => {
  const offline = await fetchHub("pkg:huggingface/openai-community/gpt2", { fetch: (async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }); }) as never });
  assert.deepEqual(offline, { ok: false, problem: { kind: "offline", message: "Can't reach Hugging Face (ENOTFOUND). Check your connection." } });
  const hang = (async (_: unknown, init: RequestInit) => new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason)))) as never;
  const slow = await fetchHub("pkg:huggingface/openai-community/gpt2", { fetch: hang, timeoutMs: 20 });
  assert.equal(!slow.ok && slow.problem.kind, "timeout");
});

test("the Hub's text is cleaned before it reaches a note (decision 0032, rule 8)", async () => {
  const esc = String.fromCharCode(0x1b);
  const hostile = { "/api/models/acme/widget": { id: "acme/widget", tags: [`cl${esc}[2Ji`], pipeline_tag: `text${esc}[31m`, cardData: { license: "mit" } } };
  const r = await fetchHub("pkg:huggingface/acme/widget", { fetch: fakeFetch(hostile) });
  assert.ok(r.ok);
  assert.equal(r.metadata.hub?.task, "text<U+001B>[31m");
  assert.deepEqual(r.metadata.topics, []);
});

test("licenceOf: SPDX ids in SPDX's case, the Hub's own ids as written, other and none unknown, several mixed", () => {
  assert.equal(licenseOf(["apache-2.0"]), "Apache-2.0");
  assert.equal(licenseOf(["cc-by-nc-sa-4.0"]), "CC-BY-NC-SA-4.0");
  assert.equal(licenseOf(["llama3.1"]), "llama3.1");
  assert.equal(licenseOf(["openrail++"]), "openrail++");
  assert.equal(licenseOf(["other"]), "unknown");
  assert.equal(licenseOf([]), "unknown");
  assert.equal(licenseOf(["mit", "apache-2.0"]), "mixed");
});

test("cardSentence: the summary's text when there is one; list items and lines with a URL are skipped", () => {
  assert.equal(cardSentence("# Model\n\n- Homepage: https://example.com\n\n## Model Summary\n\nA small model that embeds sentences for search. More text."), "A small model that embeds sentences for search.");
  assert.equal(cardSentence("# Model\n\nTry it here: https://example.com/demo\n\nAn encoder trained on four languages."), "An encoder trained on four languages.");
  assert.equal(cardSentence("# Model\n"), null);
});
