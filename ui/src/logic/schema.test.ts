import { test } from "node:test";
import assert from "node:assert/strict";
import { DRAFT_MARKER as CORE_DRAFT_MARKER, KINDS as CORE_KINDS } from "../../../src/core/note.ts";
import { readablePurl as coreReadablePurl } from "../../../src/core/identity.ts";
import { AVOID_MARK as CORE_AVOID_MARK, isAvoid as coreIsAvoid, verdictSaysAvoid as coreVerdictSaysAvoid } from "../../../src/core/recall.ts";
import { isStopTopic as coreIsStopTopic } from "../../../src/core/topic-tags.ts";
import { AVOID_MARK, avoidMark, concernLabel, DRAFT_MARKER, hookWouldAsk, isAvoid, isStopTopic, KINDS, nameConcern, packageLabel, readablePurl, TAG_PATTERN, verdictSaysAvoid } from "./schema.ts";
import { nameConcern as coreNameConcern } from "../../../src/core/text.ts";

test("nameConcern agrees with core's (decision 0032) on every case", () => {
  const cyrillic = String.fromCharCode(0x0440); // looks like p
  const cases = ["puppeteer", `${cyrillic}uppeteer`, "@babel/core", "pdf kit", "../x", "microsoft/playwright-cli", "café", ""];
  for (const name of cases) for (const bare of [true, false]) assert.equal(nameConcern(name, bare), coreNameConcern(name, bare), `${name} ${bare}`);
  assert.equal(nameConcern(`${cyrillic}uppeteer`, false), "non-ascii");
  assert.equal(nameConcern("pdf kit", true), "invalid");
  assert.equal(nameConcern("microsoft/playwright-cli", false), null);
});

test("concernLabel: the concern in words, as recall's card says it", () => {
  assert.equal(concernLabel(`${String.fromCharCode(0x0440)}ad-left`, true), " (non-ASCII letters)");
  assert.equal(concernLabel("pad kit", true), " (not a valid package name)");
  assert.equal(concernLabel("pad kit", false), null);
  assert.equal(concernLabel("left-pad", true), null);
});

// The app can't bundle core's modules (they read files), so it mirrors some of core's values and
// rules. These tests keep the mirror equal to core: core stays the single source.

test("KINDS and the draft marker equal core's", () => {
  assert.deepEqual(KINDS, CORE_KINDS);
  assert.equal(DRAFT_MARKER, CORE_DRAFT_MARKER);
});

test("isAvoid agrees with core's rule (decision 0024) on every case", () => {
  const cases = [
    { verdict: "avoid: async streams painful", avoid_when: [] },
    { verdict: "Avoid — unmaintained", avoid_when: [] },
    { verdict: "avoidable in small scripts", avoid_when: [] },
    { verdict: "fine for invoices", avoid_when: ["large PDFs"] },
    { verdict: null, avoid_when: [] },
    { verdict: "", avoid_when: [] },
    { verdict: "I avoid it", avoid_when: [] },
  ];
  for (const c of cases) assert.equal(isAvoid(c), coreIsAvoid(c), JSON.stringify(c));
});

test("verdictSaysAvoid agrees with core's (adopt, spec §2) on every case", () => {
  const cases = ["avoid: async streams painful", "Avoid — unmaintained", "avoidable in small scripts", "fine for invoices", "I avoid it", "", null];
  for (const c of cases) assert.equal(verdictSaysAvoid(c), coreVerdictSaysAvoid(c), JSON.stringify(c));
  assert.equal(verdictSaysAvoid("AVOID"), true);
  assert.equal(verdictSaysAvoid("fine; avoid the old API"), false);
});

test("isStopTopic agrees with core's stop list (decision 0030) on every case", () => {
  const cases = ["hacktoberfest", "hacktoberfest2023", "hacktoberfest-2023", "hacktoberfest20234", "hacktoberfester", "open-source", "opensource", "open-sourced", "good-first-issue", "good-first-issues", "pdf", ""];
  for (const c of cases) assert.equal(isStopTopic(c), coreIsStopTopic(c), c);
  assert.deepEqual(cases.filter(isStopTopic), ["hacktoberfest", "hacktoberfest2023", "open-source", "opensource", "good-first-issue"]);
});

test("the hook asks only for an exact avoid match; a name-only match informs", () => {
  assert.equal(hookWouldAsk({ confidence: "exact", verdict: "avoid: slow", avoid_when: [] }), true);
  assert.equal(hookWouldAsk({ confidence: "name-only", verdict: "avoid: slow", avoid_when: [] }), false);
  assert.equal(hookWouldAsk({ confidence: "exact", verdict: "fine", avoid_when: [] }), false);
});

test("an avoided alternative's mark is core's words (decision 0059); none for one that isn't", () => {
  assert.equal(AVOID_MARK, CORE_AVOID_MARK);
  assert.equal(avoidMark({ avoid: true }), " (your notes say avoid)");
  assert.equal(avoidMark({ avoid: false }), "");
});

test("readablePurl equals core's; packageLabel gives the type and the package name as people write it", () => {
  for (const purl of ["pkg:npm/%40playwright/cli", "pkg:npm/pdfkit", "pkg:github/microsoft/playwright-cli", "pkg:pypi/requests", "pkg:npm/%E0%A4%A"]) {
    assert.equal(readablePurl(purl), coreReadablePurl(purl), purl);
  }
  assert.deepEqual(packageLabel("pkg:npm/%40playwright/cli"), { type: "npm", name: "@playwright/cli" });
  assert.deepEqual(packageLabel("pkg:github/microsoft/playwright-cli"), { type: "github", name: "microsoft/playwright-cli" });
  assert.deepEqual(packageLabel("pkg:cargo/serde"), { type: "cargo", name: "serde" });
  assert.deepEqual(packageLabel("pkg:huggingface/openai-community/gpt2"), { type: "huggingface", name: "openai-community/gpt2" });
  assert.deepEqual(packageLabel("pkg:huggingface/stanfordnlp/imdb?type=dataset"), { type: "huggingface-dataset", name: "stanfordnlp/imdb" });
  assert.deepEqual(packageLabel("not a purl"), { type: "", name: "not a purl" });
});

test("tags are lowercase kebab-case, as core's tag list reads them", () => {
  for (const ok of ["pdf", "agent-skills", "e2e", "a1-b2"]) assert.match(ok, TAG_PATTERN, ok);
  for (const bad of ["PDF", "agent_skills", "-x", "x-", "a--b", "two words", ""]) assert.doesNotMatch(bad, TAG_PATTERN, bad);
});
