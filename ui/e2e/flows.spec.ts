// End-to-end flows of the local app (docs/ui.md §11) against magpie ui on a temporary journal:
// inbox review, search, add, import, conflicts, live updates, the palette and the keyboard map.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { removeFolder } from "../../src/core/copy-folder.ts";
import { STARTER_TAGS } from "../../src/core/journals.ts";
import { runSearch } from "../../src/core/search.ts";
import { runSuggest } from "../../src/core/suggest.ts";
import { tagsFromTopics } from "../../src/core/tags-from-topics.ts";
import { readNote } from "../../src/core/note.ts";
import { fromTopicsSummary } from "../src/logic/edits.ts";
import { suggestItems, whyLine } from "../src/logic/suggest.ts";
import { renderNote } from "../../src/core/write.ts";
import { expect, test, throttle } from "./fixtures.ts";
import { gitOnPath, PDFKIT } from "./journal.ts";
import { recordTimings } from "./measure.ts";

const MOD = process.platform === "darwin" ? "Meta" : "Control";
const SHARED_NOTES_OFF = "This repository has no shared notes yet. Shared notes live in .magpie/ inside the repository, so once you commit and push it, everyone who clones it, and their agents, sees them.";
const TURNED_ON = "Shared notes are on. Commit and push .magpie/ so your team gets them.";
// Today in local time, as magpie writes it (adopted:).
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

test("inbox review: Enter, write the Verdict, Ctrl+Enter; the note is reviewed and the next one opens", async ({ page, magpie }) => {
  await magpie.open(page);
  const inbox = page.getByRole("listbox", { name: "Inbox" });
  await expect(inbox.getByRole("option")).toHaveCount(3);
  const started = Date.now();
  await page.keyboard.press("Enter");
  const verdict = page.getByRole("textbox", { name: "Verdict" });
  await expect(verdict).toBeFocused();
  await page.keyboard.type("Use when entering a large unfamiliar codebase");
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByRole("status").getByText("Verdict saved")).toBeVisible();
  // The next inbox note is open, with its Verdict editor focused: no mouse needed.
  await expect(page.getByRole("heading", { level: 2, name: "microsoft/playwright-cli" })).toBeVisible();
  await expect(verdict).toBeFocused();
  expect(Date.now() - started).toBeLessThan(15_000);
  await expect(inbox.getByRole("option")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Inbox, 2 notes" })).toBeVisible();
  const text = readFileSync(magpie.note("github--egonex-ai--understand-anything.md"), "utf8");
  expect(text).toContain("## Verdict\nUse when entering a large unfamiliar codebase\n");
  expect(text).toContain("status: reviewed");
});

test("inbox review: kind, tags, tried and rating are saved with the Verdict", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Verdict" }).fill("fine for quick graphs");
  await page.getByLabel("Kind").selectOption("cli");
  await page.getByRole("group", { name: "Tags" }).getByRole("button", { name: "testing" }).click();
  await page.getByLabel("Tried it").check();
  await page.getByRole("radio", { name: "4 of 5" }).click();
  await page.getByRole("button", { name: /Save Verdict/ }).click();
  await expect(page.getByRole("status").getByText("Verdict saved")).toBeVisible();
  const text = readFileSync(magpie.note("github--egonex-ai--understand-anything.md"), "utf8");
  expect(text).toMatch(/kind: cli/);
  expect(text).toMatch(/tags: \[agent-skills, code-understanding, testing\]/);
  expect(text).toMatch(/tried: true/);
  expect(text).toMatch(/rating: 4/);
});

test("inbox review: Avoid when items, added with Enter and one removed, are saved with the Verdict by Ctrl+Enter, a typed line too", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Verdict" }).fill("fine for a first look");
  const avoid = page.getByRole("textbox", { name: "Avoid when" });
  await avoid.fill("a repo with secrets");
  await avoid.press("Enter");
  await avoid.fill("by mistake");
  await avoid.press("Enter");
  const list = page.getByRole("list", { name: "Avoid when: items to add" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("RepoMagpie will ask before egonex-ai/understand-anything is installed.")).toBeVisible();
  await list.getByRole("button", { name: "Remove by mistake" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await avoid.fill("monorepos over 1 GB");
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByRole("status").getByText("Verdict saved")).toBeVisible();
  const text = readFileSync(magpie.note("github--egonex-ai--understand-anything.md"), "utf8");
  expect(text).toContain("## Verdict\nfine for a first look\n");
  expect(text).toContain("## Avoid when\n- a repo with secrets\n- monorepos over 1 GB\n\n## What it does");
  expect(text).toContain("## Use when\n<!-- magpie:draft -->\n"); // untouched without items
});

test("inbox review: Use when items replace the section's draft, and the form says so first", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("Enter");
  await expect(page.getByText("This section holds a draft. Items you add here replace it.")).toBeVisible();
  const use = page.getByRole("textbox", { name: "Use when" });
  await use.fill("a first map of a large repo");
  await page.getByRole("button", { name: "Add to Use when" }).click();
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByRole("status").getByText("Note saved")).toBeVisible();
  const text = readFileSync(magpie.note("github--egonex-ai--understand-anything.md"), "utf8");
  expect(text).toContain("## Use when\n- a first map of a large repo\n\n## Avoid when");
  expect(text).not.toContain("onboarding onto a new project");
});

test("note view: Tried and the rating under the title; nothing for a note neither tried nor rated", async ({ page, magpie }) => {
  const file = magpie.note("github--egonex-ai--understand-anything.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("tried: false", "tried: true").replace(/^rating:.*$/m, "rating: 3"));
  await magpie.open(page);
  const inbox = page.getByRole("listbox", { name: "Inbox" });
  await inbox.getByRole("option").filter({ hasText: "Understand-Anything" }).click();
  await expect(page.locator(".note-head").getByText("Tried · rated 3 of 5")).toBeVisible();
  await inbox.getByRole("option").filter({ hasNotText: "Understand-Anything" }).first().click();
  await expect(page.locator(".note-head h2")).not.toHaveText("Egonex-AI/Understand-Anything");
  await expect(page.locator(".note-head .note-tried")).toHaveCount(0);
});

test("note view: My notes and Related are there when empty; My notes keeps multi-line Markdown as typed", async ({ page, magpie }) => {
  // A hand-written note without the two sections: saving My notes adds it at the end, nothing else changes.
  const file = magpie.note("npm--pdfkit.md");
  const before = PDFKIT.replace("\n## My notes\n\n## Related\n", "");
  writeFileSync(file, before);
  await magpie.open(page);
  await page.keyboard.press("/");
  await page.keyboard.type("pdfkit");
  await page.getByRole("listbox", { name: "Search results" }).getByRole("option").filter({ hasText: "pdfkit" }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  for (const name of ["My notes", "Related"]) await expect(page.getByRole("region", { name }).getByText("Nothing yet.")).toBeVisible();

  await page.getByRole("button", { name: "Edit My notes" }).click();
  const typed = "Tried it for invoices.\n\n- streams were painful\n  - nested item\n\n```js\n## not a heading\ndoc.pipe(stream);\n```";
  await page.getByRole("textbox", { name: "My notes" }).fill(typed);
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByRole("status").getByText("My notes saved")).toBeVisible();
  expect(readFileSync(file, "utf8")).toBe(`${before}\n## My notes\n${typed}\n`);
  const myNotes = page.getByRole("region", { name: "My notes" });
  await expect(myNotes.getByText("doc.pipe(stream);")).toBeVisible();
  await expect(page.getByRole("region", { name: "Related" }).getByText("Nothing yet.")).toBeVisible();
});

test("note view: no Open in Obsidian; Open in editor stays (decision 0026)", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("option", { name: /microsoft\/playwright-cli/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "microsoft/playwright-cli" })).toBeVisible();
  const actions = page.locator(".note-head .actions");
  await expect(actions.getByRole("button", { name: "Open in editor" })).toBeVisible();
  await expect(page.getByText(/Obsidian/)).toHaveCount(0);
  await expect(page.locator('a[href^="obsidian:"]')).toHaveCount(0);
});

// Opens a personal note through search, as a person would.
async function openByName(page: import("@playwright/test").Page, query: string, name: string) {
  await page.keyboard.press("/");
  await page.keyboard.type(query);
  await page.getByRole("listbox", { name: "Search results" }).getByRole("option").filter({ hasText: name }).first().click();
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
}

test("links: [[ autocomplete writes the link; it opens the note, which lists the link under Linked from; Back returns", async ({ page, magpie }) => {
  await magpie.open(page);
  await openByName(page, "pdfkit", "pdfkit");
  await page.getByRole("button", { name: "Edit My notes" }).click();
  const editor = page.getByRole("textbox", { name: "My notes" });
  await editor.pressSequentially("Compare with [[playw");
  const options = page.getByRole("listbox", { name: "Notes to link" }).getByRole("option");
  await expect(options.first()).toContainText("microsoft/playwright-cli");
  await expect(editor).toHaveAttribute("aria-activedescendant", (await options.first().getAttribute("id")) ?? "");
  await expect(page.getByRole("status").filter({ hasText: "to link. Up and down to choose" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(editor).toHaveValue("Compare with [[github--microsoft--playwright-cli|microsoft/playwright-cli]]");
  await expect(page.getByRole("listbox", { name: "Notes to link" })).toHaveCount(0);
  await page.keyboard.type(" and [[tast");
  await expect(options.first()).toContainText("taste-skill");
  await page.keyboard.press("Escape"); // closes the list, leaves the text, keeps the editor open
  await expect(page.getByRole("listbox", { name: "Notes to link" })).toHaveCount(0);
  await expect(editor).toHaveValue("Compare with [[github--microsoft--playwright-cli|microsoft/playwright-cli]] and [[tast");
  await editor.fill("Compare with [[github--microsoft--playwright-cli|microsoft/playwright-cli]].");
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByRole("status").getByText("My notes saved")).toBeVisible();
  expect(readFileSync(magpie.note("npm--pdfkit.md"), "utf8")).toContain("## My notes\nCompare with [[github--microsoft--playwright-cli|microsoft/playwright-cli]].\n");

  await page.getByRole("region", { name: "My notes" }).getByRole("link", { name: "microsoft/playwright-cli" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "microsoft/playwright-cli" })).toBeVisible();
  const linkedFrom = page.getByRole("region", { name: "Linked from" });
  await expect(linkedFrom.getByRole("listitem")).toHaveText(["pdfkitin My notes"]);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Linked from" }).getByText("No other note links here.")).toBeVisible();
});

test("links: an unresolved link is marked in words, not by colour alone; a missing one opens Add with the target", async ({ page, magpie }) => {
  writeFileSync(magpie.note("npm--pdfkit.md"), PDFKIT.replace("## Related\n", "## Related\n- [[puppeteer|Puppeteer]] instead\n"));
  await magpie.open(page);
  await openByName(page, "pdfkit", "pdfkit");
  const link = page.getByRole("region", { name: "Related" }).getByRole("button", { name: /^Puppeteer/ });
  await expect(link).toHaveAttribute("title", "No note named “puppeteer” in this journal");
  await expect(link).toHaveAccessibleName("Puppeteer (No note named “puppeteer” in this journal. Add it.)");
  await expect(link).toHaveCSS("text-decoration-style", "dashed");
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "Add a note" })).toBeVisible();
  await expect(page.getByLabel("Package, PURL or GitHub URL")).toHaveValue("puppeteer");
});

test("links: an ambiguous link opens Search with its name; a missing file stem opens Add with the PURL it stands for", async ({ page, magpie }) => {
  writeFileSync(magpie.note("npm--pdfkit.md"), PDFKIT.replace("## Related\n", "## Related\n- [[zod]] or [[npm--puppeteer]]\n"));
  for (const type of ["npm", "pypi"]) {
    writeFileSync(magpie.note(`${type}--zod.md`), renderNote({ id: `pkg:${type}/zod`, name: "zod", explored: "2026-10-04", kind: "library", tags: [], verdict: `the ${type} one` }));
  }
  await magpie.open(page);
  await openByName(page, "pdfkit", "pdfkit");
  const related = page.getByRole("region", { name: "Related" });
  const ambiguous = related.getByRole("button", { name: /^zod/ });
  await expect(ambiguous).toHaveAttribute("title", "Several notes are named “zod”");
  await expect(ambiguous).toHaveAccessibleName("zod (Several notes are named “zod”. Search for it.)");
  await ambiguous.click();
  const search = page.getByRole("searchbox", { name: "Search notes" });
  await expect(search).toHaveValue("zod");
  const results = page.getByRole("listbox", { name: "Search results" }).getByRole("option");
  await expect(results.filter({ hasText: /the (npm|pypi) one/ })).toHaveCount(2);

  await search.fill("pdfkit");
  await results.filter({ hasText: "pdfkit" }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  await related.getByRole("button", { name: /^npm--puppeteer/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add a note" })).toBeVisible();
  await expect(page.getByLabel("Package, PURL or GitHub URL")).toHaveValue("pkg:npm/puppeteer");
});

test("links: Linked from refreshes when another note links here on disk", async ({ page, magpie }) => {
  await magpie.open(page);
  await openByName(page, "playwright", "microsoft/playwright-cli");
  await expect(page.getByRole("region", { name: "Linked from" }).getByText("No other note links here.")).toBeVisible();
  writeFileSync(magpie.note("npm--pdfkit.md"), PDFKIT.replace("## Related\n", "## Related\n- [[github--microsoft--playwright-cli]]\n"));
  await expect(page.getByRole("region", { name: "Linked from" }).getByRole("link", { name: "pdfkit" })).toBeVisible({ timeout: 10_000 });
});

test("alternatives: add a note and a name without one, see the relation on both notes, remove them; the file is as before", async ({ page, magpie }) => {
  const file = magpie.note("npm--pdfkit.md");
  await magpie.open(page);
  await openByName(page, "pdfkit", "pdfkit");
  const row = page.getByRole("region", { name: "Alternatives" });
  await row.getByRole("button", { name: "Add an alternative" }).click();
  const box = page.getByRole("combobox", { name: /^Add an alternative/ });
  await expect(box).toBeFocused();
  await box.pressSequentially("playw");
  await expect(page.getByRole("listbox", { name: "Alternatives to add" }).getByRole("option").first()).toContainText("microsoft/playwright-cli");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").getByText("microsoft/playwright-cli added as an alternative")).toBeVisible();
  expect(readFileSync(file, "utf8")).toBe(PDFKIT.replace("status: reviewed\n", 'status: reviewed\nalternatives: ["[[github--microsoft--playwright-cli]]"]\n'));

  await row.getByRole("button", { name: "Add an alternative" }).click();
  await box.fill("wkhtmltopdf");
  await expect(page.getByRole("option", { name: "Add “wkhtmltopdf”, no note yet" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(row.getByRole("button", { name: /^wkhtmltopdf/ })).toHaveAttribute("title", "No note named “wkhtmltopdf” in this journal");

  await row.getByRole("link", { name: "microsoft/playwright-cli" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "microsoft/playwright-cli" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Alternatives" }).getByText("Alternative to:")).toBeVisible();
  await expect(page.getByRole("region", { name: "Alternatives" }).getByRole("link", { name: "pdfkit" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Linked from" }).getByRole("listitem")).toHaveText(["pdfkitas an alternative"]);

  await page.goBack();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  const both = readFileSync(file, "utf8");
  await row.getByRole("button", { name: "Remove microsoft/playwright-cli from alternatives" }).click();
  await expect(page.getByRole("status").getByText("microsoft/playwright-cli removed from alternatives")).toBeVisible();
  // Undo puts it back where it was.
  await row.getByRole("button", { name: "Undo" }).click();
  await expect(row.getByRole("listitem").first()).toContainText("microsoft/playwright-cli");
  expect(readFileSync(file, "utf8")).toBe(both);
  await row.getByRole("button", { name: "Remove microsoft/playwright-cli from alternatives" }).click();
  await expect(row.getByRole("button", { name: "Undo" })).toBeVisible();
  await row.getByRole("button", { name: "Remove wkhtmltopdf from alternatives" }).click();
  await expect(row.getByRole("listitem")).toHaveCount(0);
  expect(readFileSync(file, "utf8")).toBe(PDFKIT);
});

test("topics: a chip in the review adds the tag and appends it to tags.md; the rest of tags.md stays", async ({ page, magpie }) => {
  const tagsFile = join(magpie.journal, "tags.md");
  const before = readFileSync(tagsFile, "utf8");
  await magpie.open(page);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: "Egonex-AI/Understand-Anything" })).toBeVisible();
  const topics = page.getByRole("group", { name: "From GitHub topics" });
  // GitHub's order, at most 8, none the note has as a tag.
  await expect(topics.getByRole("button")).toHaveText(["antigravity-skills", "business-knowledge", "claude-code", "claude-skills", "codebase-analysis", "codex", "codex-skills", "developer-tools-ai-agent"]);
  await topics.getByRole("button", { name: "Add tag claude-code" }).click();
  await expect(page.getByRole("group", { name: "Tags" }).getByRole("button", { name: "claude-code" })).toHaveAttribute("aria-pressed", "true");
  await expect(topics.getByRole("button", { name: "Add tag claude-code" })).toHaveCount(0);
  expect(readFileSync(tagsFile, "utf8")).toBe(`${before}- \`claude-code\`\n`);
  await page.getByRole("textbox", { name: "Verdict" }).fill("fine for a first look at a codebase");
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByRole("status").getByText("Verdict saved")).toBeVisible();
  expect(readFileSync(magpie.note("github--egonex-ai--understand-anything.md"), "utf8")).toMatch(/^tags: \[agent-skills, code-understanding, claude-code\]$/m);
});

test("topics: without tags.md the chips wait for Create tag list", async ({ page, magpie }) => {
  rmSync(join(magpie.journal, "tags.md"));
  await magpie.open(page);
  await page.keyboard.press("Enter");
  const chip = page.getByRole("group", { name: "From GitHub topics" }).getByRole("button", { name: "Add tag codex", exact: true });
  await expect(chip).toBeDisabled();
  await expect(page.getByText("This journal has no tag list yet. Create it first")).toBeVisible();
  await page.getByRole("button", { name: "Create tag list" }).first().click();
  await expect(chip).toBeEnabled();
  await chip.click();
  // The click writes tags.md, then marks the tag: wait for the mark before reading the file.
  await expect(page.getByRole("group", { name: "Tags" }).getByRole("button", { name: "codex" })).toHaveAttribute("aria-pressed", "true");
  expect(readFileSync(join(magpie.journal, "tags.md"), "utf8")).toBe(`${STARTER_TAGS}- \`codex\`\n`);
});

test("topics: Add's preview shows the tags the save writes; one can be removed, a chip adds one, and the save sends them", async ({ page, magpie }) => {
  // No network in these tests: the preview and the save of a GitHub URL are served here; core's
  // side (the ranking, tags.md) has its own tests.
  await page.route("**/api/note/preview", (route) =>
    route.fulfill({
      json: {
        id: "pkg:github/acme/widget", journal: "personal", path: null, exists: false, verdict: null, name: "acme/widget", url: "https://github.com/acme/widget",
        what_it_does: "Widgets.", language: "TypeScript", license: "MIT", topics: ["widget", "testing", "charts", "graphs"], topic_tags: ["testing", "charts", "graphs"],
        kind: "library", tags: ["testing", "charts"], packages: [], skills: [], warnings: [],
      },
    }),
  );
  let sent: unknown = null;
  await page.route("**/api/note", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    sent = route.request().postDataJSON();
    return route.fulfill({ json: { id: "pkg:github/acme/widget", journal: "personal", path: null, created: true, status: "inbox", warnings: [], alternatives_added: [], alternatives_present: [], tags_md_added: ["graphs"] } });
  });
  const tagsBefore = readFileSync(join(magpie.journal, "tags.md"), "utf8");
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("https://github.com/acme/widget");
  await page.getByRole("button", { name: "Preview" }).click();
  const preview = page.getByRole("region", { name: "Preview" });
  const topics = page.getByRole("group", { name: "From GitHub topics" });
  await expect(topics.getByRole("button")).toHaveText(["graphs"]); // core's ranking, without the tags shown
  await preview.getByRole("button", { name: "Remove tag charts" }).click();
  await expect(topics.getByRole("button")).toHaveText(["charts", "graphs"]);
  await topics.getByRole("button", { name: "Add tag graphs" }).click();
  await expect(preview.getByRole("button", { name: /^Remove tag / })).toHaveCount(2);
  expect(readFileSync(join(magpie.journal, "tags.md"), "utf8")).toBe(tagsBefore); // nothing written before Save
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("status").getByText("Saved to your personal journal")).toBeVisible();
  expect(sent).toEqual({ target: "https://github.com/acme/widget", to: "personal", tags: ["testing", "graphs"] });
});

test("Add GitHub topics as tags: the first click says what it will do and writes nothing; the second applies it; a second run adds nothing", async ({ page, magpie }) => {
  const notesDir = join(magpie.journal, "notes");
  const read = () => Object.fromEntries([...readdirSync(notesDir), "../tags.md"].map((f) => [f, readFileSync(join(notesDir, f), "utf8")]));
  const before = read();
  const place = { home: magpie.journal, env: { MAGPIE_HOME: magpie.journal }, cwd: magpie.journal };
  const expected = tagsFromTopics({ journal: "personal", dryRun: true }, place).document;
  expect(expected.notes.length).toBeGreaterThan(0);

  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("button", { name: "Add GitHub topics as tags" }).click();
  const panel = page.getByRole("region", { name: "Add GitHub topics as tags" });
  await expect(panel.getByText(fromTopicsSummary(expected))).toBeVisible();
  expect(read()).toEqual(before);

  await panel.getByRole("button", { name: "Add the tags" }).click();
  const count = expected.notes.reduce((sum, n) => sum + n.added.length, 0);
  await expect(page.getByRole("status").getByText(`Added ${count} tags to ${expected.notes.length} notes`)).toBeVisible();
  await expect(panel).toHaveCount(0);
  for (const note of expected.notes) {
    const tags = readNote(readFileSync(note.path, "utf8")).frontmatter.tags as string[];
    expect(tags.slice(-note.added.length)).toEqual(note.added);
    expect(tags.length).toBeLessThanOrEqual(8);
  }
  expect(readFileSync(join(magpie.journal, "tags.md"), "utf8")).toBe(`${before["../tags.md"]}${expected.tags_md_added.map((t) => `- \`${t}\`\n`).join("")}`);
  // The sidebar's tags come from the notes: the list reloaded.
  await expect(page.getByRole("navigation", { name: "Journals and screens" }).getByRole("button", { name: new RegExp(`^${expected.tags_md_added[0]}\\s*\\d+$`) })).toBeVisible();

  await page.getByRole("button", { name: "Add GitHub topics as tags" }).click();
  await expect(panel.getByText("Nothing to add: every note has its GitHub topics as tags, or 8 tags already.")).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
});

test("the sidebar shows the 15 tags with the most notes; Show all N tags expands in place and collapses again", async ({ page, magpie }) => {
  // One more note with 20 tags of its own: the journal now has more than 15 tags.
  const many = Array.from({ length: 20 }, (_, i) => `many-${String(i).padStart(2, "0")}`);
  writeFileSync(magpie.note("npm--many-tags.md"), renderNote({ id: "pkg:npm/many-tags", name: "many-tags", explored: "2026-10-09", kind: "library", tags: many }));
  const counts = new Map<string, number>();
  for (const file of readdirSync(join(magpie.journal, "notes"))) {
    const tags = readNote(readFileSync(magpie.note(file), "utf8")).frontmatter.tags;
    for (const tag of Array.isArray(tags) ? (tags as string[]) : []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const sorted = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([tag]) => tag);
  expect(sorted.length).toBeGreaterThan(15);

  await magpie.open(page);
  const nav = page.getByRole("navigation", { name: "Journals and screens" });
  const tag = (name: string) => nav.getByRole("button", { name: new RegExp(`^${name}\\s*\\d+$`) });
  for (const name of sorted.slice(0, 15)) await expect(tag(name)).toBeVisible();
  for (const name of sorted.slice(15)) await expect(tag(name)).toHaveCount(0);

  const more = nav.getByRole("button", { name: `Show all ${sorted.length} tags` });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await more.click();
  for (const name of sorted) await expect(tag(name)).toBeVisible();
  const fewer = nav.getByRole("button", { name: "Show fewer tags" });
  await expect(fewer).toHaveAttribute("aria-expanded", "true");
  await tag(sorted[sorted.length - 1]).click(); // open a tag past the first 15
  await fewer.click();
  for (const name of sorted.slice(15, -1)) await expect(tag(name)).toHaveCount(0);
  await expect(tag(sorted[sorted.length - 1])).toBeVisible(); // the open tag stays
  await expect(page.getByRole("heading", { level: 1, name: `Tag: ${sorted[sorted.length - 1]}` })).toBeVisible();
});

test("alternatives: entries written by hand stay as written; Undo brings back a removed one with its label", async ({ page, magpie }) => {
  const file = magpie.note("npm--pdfkit.md");
  const handWritten = PDFKIT.replace("status: reviewed\n", "status: reviewed\nalternatives:\n  - '[[github--microsoft--playwright-cli|Playwright]]'  # mine\n  - \"[[yup]]\"\n");
  writeFileSync(file, handWritten);
  await magpie.open(page);
  await openByName(page, "pdfkit", "pdfkit");
  const row = page.getByRole("region", { name: "Alternatives" });
  await expect(row.getByRole("link", { name: "Playwright" })).toBeVisible();
  await row.getByRole("button", { name: "Remove yup from alternatives" }).click();
  await expect(page.getByRole("status").getByText("yup removed from alternatives")).toBeVisible();
  expect(readFileSync(file, "utf8")).toBe(handWritten.replace('  - "[[yup]]"\n', ""));
  await row.getByRole("button", { name: "Remove Playwright from alternatives" }).click();
  await expect(page.getByRole("status").getByText("Playwright removed from alternatives")).toBeVisible();
  await row.getByRole("button", { name: "Undo" }).click();
  await expect(row.getByRole("link", { name: "Playwright" })).toBeVisible();
  expect(readFileSync(file, "utf8")).toBe(PDFKIT.replace("status: reviewed\n", 'status: reviewed\nalternatives: ["[[github--microsoft--playwright-cli|Playwright]]"]\n'));
});

// Domains (decision 0040): suggested ones outlined until the person picks them.
const UNDERSTAND = "github--egonex-ai--understand-anything.md";
function withDomains(magpie: { note: (file: string) => string }, file: string, lines: string) {
  const path = magpie.note(file);
  writeFileSync(path, readFileSync(path, "utf8").replace("tried:", `${lines}tried:`));
}

test("domains: the review shows the suggested ones outlined; one picked is saved by Ctrl+Enter; the other stays suggested", async ({ page, magpie }) => {
  withDomains(magpie, UNDERSTAND, "domains_suggested: [ai, tooling]\n");
  await magpie.open(page);
  await page.keyboard.press("Enter");
  const domains = page.getByRole("group", { name: "Domains" });
  await expect(domains.getByRole("button")).toHaveCount(16);
  await expect(domains.getByRole("button", { name: "ai (suggested)" })).toHaveAttribute("aria-pressed", "false");
  await domains.getByRole("button", { name: "ai (suggested)" }).click();
  await expect(domains.getByRole("button", { name: "ai", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("textbox", { name: "Verdict" }).fill("good for a first map of a codebase");
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByRole("status").getByText("Verdict saved")).toBeVisible();
  const text = readFileSync(magpie.note(UNDERSTAND), "utf8");
  expect(text).toContain("domains: [ai]\ndomains_suggested: [tooling]\n");
});

test("domains: the sidebar counts them; a domain lists its notes; a suggested chip's check confirms it on disk", async ({ page, magpie }) => {
  withDomains(magpie, UNDERSTAND, "domains_suggested: [tooling]\n");
  withDomains(magpie, "npm--pdfkit.md", "domains: [tooling]\n");
  await magpie.open(page);
  const tooling = page.getByRole("navigation").getByRole("button", { name: "tooling" });
  await expect(tooling).toHaveAttribute("title", "tooling: 1 confirmed, 1 suggested");
  await expect(tooling).toContainText("2");
  await tooling.click();
  const list = page.getByRole("listbox", { name: "Domain: tooling" });
  await expect(list.getByRole("option")).toHaveCount(2);
  await list.getByRole("option", { name: /Understand-Anything/ }).click();
  const pane = page.locator('section[aria-label="Note"]');
  await pane.getByRole("button", { name: "Confirm the domain tooling" }).click();
  await expect(page.getByRole("status").getByText("Domain tooling confirmed")).toBeVisible();
  await expect(pane.getByRole("button", { name: "Confirm the domain tooling" })).toHaveCount(0);
  expect(readFileSync(magpie.note(UNDERSTAND), "utf8")).toContain("domains: [tooling]\ndomains_suggested: []\n");
});

test("domains: a suggested chip's × removes only that suggestion; the toast's Undo puts it back where it was", async ({ page, magpie }) => {
  withDomains(magpie, UNDERSTAND, "domains: [ai]\ndomains_suggested: [api, tooling, testing]   # RepoMagpie's\n");
  const before = readFileSync(magpie.note(UNDERSTAND), "utf8");
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /Understand-Anything/ }).click();
  const pane = page.locator('section[aria-label="Note"]');
  const remove = pane.getByRole("button", { name: "Remove suggested domain tooling" });
  await expect(remove).toHaveAttribute("title", "Remove the suggestion tooling");
  await remove.click();
  const status = page.getByRole("status");
  await expect(status.getByText("Suggested domain tooling removed")).toBeVisible();
  await expect(remove).toHaveCount(0);
  expect(readFileSync(magpie.note(UNDERSTAND), "utf8")).toBe(before.replace("[api, tooling, testing]", "[api, testing]"));
  const details = pane.getByRole("list", { name: "Details" });
  await expect(details.locator(".chip.domain:not(.suggested)")).toHaveText(["ai"]);

  await status.getByRole("button", { name: "Undo" }).click();
  await expect(status.getByText("Suggested domain tooling restored")).toBeVisible();
  await expect(remove).toBeVisible();
  expect(readFileSync(magpie.note(UNDERSTAND), "utf8")).toBe(before);
  await expect(details.locator(".chip.domain.suggested")).toHaveText(["api (suggested)", "tooling (suggested)", "testing (suggested)"]);
});

test("domains: the × is reached by Tab after the check, works with Enter, and passes focus to the next suggestion; the last leaves []", async ({ page, magpie }) => {
  withDomains(magpie, UNDERSTAND, "domains_suggested: [api, tooling]\n");
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /Understand-Anything/ }).click();
  const pane = page.locator('section[aria-label="Note"]');
  await pane.getByRole("button", { name: "Confirm the domain api" }).focus();
  await page.keyboard.press("Tab");
  await expect(pane.getByRole("button", { name: "Remove suggested domain api" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").getByText("Suggested domain api removed")).toBeVisible();
  await expect(pane.getByRole("button", { name: "Remove suggested domain tooling" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").getByText("Suggested domain tooling removed")).toBeVisible();
  await expect(page.getByRole("article")).toBeFocused();
  expect(readFileSync(magpie.note(UNDERSTAND), "utf8")).toContain("\ndomains_suggested: []\ntried:");
  // The newest toast's Undo, with the keyboard.
  await page.getByRole("status").getByRole("button", { name: "Undo" }).last().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").getByText("Suggested domain tooling restored")).toBeVisible();
  expect(readFileSync(magpie.note(UNDERSTAND), "utf8")).toContain("\ndomains_suggested: [tooling]\ntried:");
});

test("domains: on a slow CPU, focus still passes from each removed suggestion's × to the next one", async ({ page, magpie }) => {
  const suggested = ["api", "tooling", "testing", "database", "security", "devops", "auth"];
  withDomains(magpie, UNDERSTAND, `domains_suggested: [${suggested.join(", ")}]\n`);
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /Understand-Anything/ }).click();
  const pane = page.locator('section[aria-label="Note"]');
  await pane.getByRole("button", { name: "Remove suggested domain api" }).focus();
  // The × is disabled while the removal saves; the next one can take focus only once the saved
  // note is on screen, which on a busy machine can come after the next frame.
  await throttle(page, 6);
  for (const [i, domain] of suggested.slice(0, -1).entries()) {
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").getByText(`Suggested domain ${domain} removed`)).toBeVisible();
    await expect(pane.getByRole("button", { name: `Remove suggested domain ${suggested[i + 1]}` })).toBeFocused();
  }
});

test("domains: removing a suggestion works in the project journal too", async ({ page, magpie }) => {
  const text = PDFKIT.replace("tried:", "domains_suggested: [api, tooling]\ntried:");
  writeFileSync(magpie.note("npm--pdfkit.md", "project"), text);
  await magpie.open(page);
  await page.getByRole("radio", { name: "Project" }).click();
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option").filter({ hasText: "pdfkit" }).click();
  await page.locator('section[aria-label="Note"]').getByRole("button", { name: "Remove suggested domain api" }).click();
  await expect(page.getByRole("status").getByText("Suggested domain api removed")).toBeVisible();
  expect(readFileSync(magpie.note("npm--pdfkit.md", "project"), "utf8")).toBe(text.replace("[api, tooling]", "[tooling]"));
});

// Block mode (decision 0069): the switch under the sharing line writes settings.json, which the
// hook reads; a reload shows what the file says.
test("project: the block mode switch writes .magpie/settings.json and says to commit it; a broken file shows it off, and why", async ({ page, magpie }) => {
  const file = join(magpie.project, ".magpie", "settings.json");
  await magpie.open(page);
  await page.getByRole("radio", { name: "Project" }).click();
  const group = page.getByRole("radiogroup", { name: "Block mode" });
  await expect(group.getByRole("radio", { name: "Off" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText(/^Off: RepoMagpie asks before an agent installs a package this journal says to avoid\./)).toBeVisible();
  await group.getByRole("radio", { name: "On" }).click();
  await expect(page.getByText("Block mode is on. Commit .magpie/settings.json so it applies to your team.")).toBeVisible();
  await expect(group.getByRole("radio", { name: "On" })).toHaveAttribute("aria-checked", "true");
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ block_mode: true });

  await page.reload();
  await page.getByRole("radio", { name: "Project" }).click();
  await expect(group.getByRole("radio", { name: "On" })).toHaveAttribute("aria-checked", "true");
  await group.getByRole("radio", { name: "Off" }).click();
  await expect(page.getByText("Block mode is off. Commit .magpie/settings.json so it applies to your team.")).toBeVisible();
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ block_mode: false });

  writeFileSync(file, "{");
  await page.reload();
  await page.getByRole("radio", { name: "Project" }).click();
  await expect(page.getByText("Off: .magpie/settings.json can't be read. Fix it, or delete it and turn block mode on here.")).toBeVisible();
  await expect(group.getByRole("radio", { checked: true })).toHaveCount(0);
  await group.getByRole("radio", { name: "On" }).click();
  await expect(page.getByText(/^Couldn't change block mode\. Won't change .*settings\.json: /)).toBeVisible();
  expect(readFileSync(file, "utf8")).toBe("{");
});

test("search: the domain filter keeps only notes with it; each row says why it matched", async ({ page, magpie }) => {
  withDomains(magpie, "npm--pdfkit.md", "domains: [tooling]\n");
  await magpie.open(page);
  await page.keyboard.press("/");
  await page.keyboard.type("pdf");
  const results = page.getByRole("listbox", { name: "Search results" });
  await expect(results.getByRole("option").first()).toContainText("Matched: word");
  await page.getByLabel("Domain").selectOption("tooling");
  await expect(results.getByRole("option")).toHaveCount(1);
  await expect(results.getByRole("option").first()).toContainText("pdfkit");
  await expect(results.getByRole("option").first()).toContainText("Matched: domain tooling");
});

test("search: / focuses the box, Verdicts first, Enter opens the note; the status filter applies", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.keyboard.type("pdf");
  const results = page.getByRole("listbox", { name: "Search results" });
  await expect(results.getByRole("option").first()).toContainText("pdfkit");
  await expect(results.getByRole("option").first()).toContainText("avoid: async streams painful");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  await page.getByRole("searchbox").fill("skills");
  await expect(results.getByRole("option")).toHaveCount(6); // 4 reviewed notes and 2 in the inbox
  await page.getByRole("radio", { name: "Inbox" }).click();
  await expect(results.getByRole("option")).toHaveCount(2);
  await expect(results.getByRole("option")).toContainText(["no verdict yet", "no verdict yet"]);
});

test("search: an empty query lists every note, Verdicts first; the right pane says how to search from anywhere", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("/");
  const results = page.getByRole("listbox", { name: "Search results" }).getByRole("option");
  await expect(results).toHaveCount(10); // the 9 readable personal notes and the project's one
  await expect(results.first()).not.toContainText("no verdict yet");
  await expect(results.last()).toContainText("no verdict yet");
  await expect(page.getByRole("region", { name: "Note" })).toHaveText(/^Pick a note on the left\. Press (⌘|Ctrl)\+K to search from anywhere\.$/);
  await page.getByRole("group", { name: "Filters" }).getByRole("radio", { name: "Project" }).click();
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText("puppeteer");
});

test("search: a match the Reviewed filter hides is named, and Show inbox notes shows it", async ({ page, magpie }) => {
  writeFileSync(magpie.note("npm--qrcode.md"), renderNote({ id: "pkg:npm/qrcode", name: "qrcode", explored: "2026-10-04", kind: "library", tags: [] }));
  await magpie.open(page);
  await page.keyboard.press("/");
  await page.keyboard.type("qrcode");
  const results = page.getByRole("listbox", { name: "Search results" }).getByRole("option");
  await expect(results).toHaveCount(1);
  await page.getByRole("radio", { name: "Reviewed" }).click();
  await expect(page.getByText("No reviewed notes match “qrcode”. 1 inbox note does.")).toBeVisible();
  await page.getByRole("button", { name: "Show inbox notes" }).click();
  await expect(page.getByRole("radio", { name: "Inbox" })).toBeChecked();
  await expect(results.first()).toContainText("qrcode");
});

test.describe("no project", () => {
  test.use({ noProject: true });

  test("search: one journal, so no Journal switch; no empty state or hint mentions a project", async ({ page, magpie }) => {
    await magpie.open(page);
    await page.keyboard.press("/");
    const pane = page.getByRole("main");
    await expect(page.getByRole("listbox", { name: "Search results" }).getByRole("option")).toHaveCount(9);
    await expect(page.getByRole("group", { name: "Filters" }).getByRole("radiogroup", { name: "Journal" })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Search notes" }).fill("nothing-matches-this");
    await expect(page.getByText("No notes match “nothing-matches-this”. Try other words.")).toBeVisible();
    await expect(pane).not.toContainText(/project|both journals/i);
  });

  // The project switcher (decision 0070): outside a git repository, the Project view offers to open
  // one, and there is no button to start shared notes. A folder inside a repository opens the
  // repository; a second one comes from the recent list; every view follows; forget leaves the folder.
  test("project switcher: open a project by path, switch from the recent list, every view follows, forget one", async ({ page, magpie }) => {
    const app = magpie.project;
    const other = join(magpie.home, "code", "other");
    mkdirSync(join(app, "src"), { recursive: true });
    mkdirSync(join(other, ".git"), { recursive: true });
    mkdirSync(join(other, ".magpie", "notes"), { recursive: true });
    writeFileSync(join(other, ".magpie", "notes", "npm--zod.md"), renderNote({ id: "pkg:npm/zod", name: "zod", explored: "2026-10-02", kind: "library", tags: [], verdict: "the other team validates with zod" }));
    writeFileSync(join(other, "package.json"), JSON.stringify({ dependencies: { zod: "*" } }));

    await magpie.open(page);
    await page.getByRole("button", { name: /All notes/ }).click();
    await page.getByRole("radio", { name: "Project" }).click();
    await expect(page.getByRole("heading", { name: "Open a project" })).toBeVisible();
    await expect(page.getByText("No recent projects yet.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Turn on shared notes/ })).toHaveCount(0);

    // A wrong path says why and opens nothing; a subfolder opens the repository.
    const field = page.getByRole("textbox", { name: "Open a folder" });
    await field.fill(join(magpie.home, "nowhere"));
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("That path doesn't exist.");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await field.fill(join(app, "src"));
    await page.getByRole("button", { name: "Open", exact: true }).click();
    const notes = page.getByRole("listbox", { name: "All notes" });
    await expect(notes.getByRole("option", { name: /puppeteer/ })).toBeVisible();

    // From the Project view's header, open the second repository by path.
    const switchProject = page.getByRole("button", { name: "Switch project" });
    await switchProject.click();
    await expect(switchProject).toHaveAttribute("aria-expanded", "true");
    const menu = page.getByRole("group", { name: "Switch project" });
    await expect(menu.getByRole("listitem")).toHaveCount(1);
    await expect(menu.getByRole("button", { name: /^app/ })).toBeDisabled(); // the current one
    await menu.getByRole("textbox", { name: "Open a folder" }).fill(other);
    await menu.getByRole("button", { name: "Open", exact: true }).click();
    await expect(menu).toHaveCount(0);
    await expect(notes.getByRole("option", { name: /zod/ })).toBeVisible();
    await expect(notes.getByRole("option", { name: /puppeteer/ })).toHaveCount(0);

    // Every view reads the new project: search, Suggest, the graph.
    await page.keyboard.press("/");
    await page.getByRole("searchbox", { name: "Search notes" }).fill("validates");
    await expect(page.getByRole("listbox", { name: "Search results" }).getByRole("option", { name: /zod/ })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search notes" }).fill("puppeteer");
    const hits = page.getByRole("listbox", { name: "Search results" }).getByRole("option");
    await expect(hits).toHaveCount(1); // the personal pdfkit note says "use puppeteer"
    await expect(hits.filter({ hasText: /^puppeteer/ })).toHaveCount(0);
    await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
    await expect(page.getByText(`From the manifests and README in ~${sep}code${sep}other.`)).toBeVisible();
    await page.getByRole("navigation").getByRole("button", { name: "Graph" }).click();
    await expect(page.getByRole("status").filter({ hasText: /^Showing/ })).toHaveText(/^Showing 1 note,/);

    // Back to the first from the recent list: newest first, with its folder under ~.
    await page.getByRole("button", { name: /All notes/ }).click();
    await page.getByRole("button", { name: "Switch project" }).click();
    const rows = menu.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText(`~${sep}code${sep}other`);
    await expect(rows.nth(0)).toContainText("Current");
    await expect(rows.nth(1)).toContainText(`~${sep}code${sep}app`);
    await rows.nth(1).getByRole("button", { name: /^app/ }).click();
    await expect(notes.getByRole("option", { name: /puppeteer/ })).toBeVisible();
    await expect(notes.getByRole("option", { name: /zod/ })).toHaveCount(0);

    // Forget the other one: gone from the list, its folder untouched.
    await page.getByRole("button", { name: "Switch project" }).click();
    await menu.getByRole("button", { name: "Forget other" }).click();
    await expect(rows).toHaveCount(1);
    expect(existsSync(join(other, ".magpie", "notes", "npm--zod.md"))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Switch project" })).toBeFocused();
  });
});

test.describe("an empty journal", () => {
  test.use({ empty: true, noProject: true });

  test("search: says the journal has no notes yet, and Discover and Import are a click away", async ({ page, magpie }) => {
    await magpie.open(page);
    await page.keyboard.press("/");
    await expect(page.getByText("No notes in this journal yet. Add one from Discover or Import, or ask your agent to note a repo or tool you've tried.")).toBeVisible();
    await page.getByRole("main").getByRole("button", { name: "Import" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /Import/ })).toBeVisible();
  });
});

test("add: preview a package, write the Verdict, save; the note is on disk", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("pkg:npm/left-pad");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("region", { name: "Preview" })).toContainText("New note");
  await page.getByLabel(/^Verdict/).fill("avoid: use String.prototype.padStart");
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByText("Saved to your personal journal: pkg:npm/left-pad")).toBeVisible();
  const text = readFileSync(magpie.note("npm--left-pad.md"), "utf8");
  expect(text).toContain("## Verdict\navoid: use String.prototype.padStart\n");
  await page.getByRole("button", { name: "Open the note" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "left-pad" })).toBeVisible();
});

test("add: Use when and Avoid when items are written in the user's words; the avoid item makes Check a package show that the hook asks first", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("pkg:npm/left-pad");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("region", { name: "Preview" })).toContainText("New note");
  const use = page.getByRole("textbox", { name: "Use when" });
  await use.fill("padding ids in an old script");
  await use.press("Enter");
  await page.getByRole("textbox", { name: "Avoid when" }).fill("new code: padStart exists");
  await expect(page.getByText("RepoMagpie will ask before left-pad is installed.")).toBeVisible();
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByText("Saved to your personal journal: pkg:npm/left-pad. It is in the Inbox until it has a Verdict.")).toBeVisible();
  const text = readFileSync(magpie.note("npm--left-pad.md"), "utf8");
  expect(text).toContain("## Use when\n- padding ids in an old script\n");
  expect(text).toContain("## Avoid when\n- new code: padStart exists\n");
  expect(text).not.toContain("magpie:draft");

  await page.getByRole("button", { name: "Check a package" }).click();
  await page.getByLabel("Packages").fill("left-pad");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("In Claude Code, Gemini CLI and Antigravity CLI, the hook asks you first.")).toBeVisible();
});

test("add: a note that already has a Verdict says so before you write one", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("pkg:npm/pdfkit");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("This note already has a Verdict")).toBeVisible();
  await expect(page.getByLabel(/^Verdict/)).toBeDisabled();
});

test("import: check the lines (nothing written), then import them", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByLabel("Lines").fill("- pkg:npm/left-pad — verdict: avoid; use padStart\n- pkg:pypi/requests — use: HTTP in scripts\n- not a package!");
  await page.getByRole("button", { name: "Check lines" }).click();
  await expect(page.getByText("Nothing written yet: 2 new, 1 skipped.")).toBeVisible();
  await expect(page.getByRole("row", { name: /not a package!.*skipped Not a URL or a package name\./ })).toBeVisible();
  expect(existsSync(magpie.note("npm--left-pad.md"))).toBe(false);
  await page.getByRole("button", { name: "Import 2 lines" }).click();
  await expect(page.getByText("2 created, 1 skipped.")).toBeVisible();
  expect(readFileSync(magpie.note("npm--left-pad.md"), "utf8")).toContain("avoid; use padStart");
  expect(existsSync(magpie.note("pypi--requests.md"))).toBe(true);
  // A change to the lines needs a new check.
  await page.getByLabel("Lines").fill("- pkg:npm/chalk");
  await expect(page.getByRole("main").getByRole("button", { name: "Import", exact: true })).toBeDisabled();
  // Lines already in the journal: nothing new, so nothing to import.
  await page.getByLabel("Lines").fill("pkg:npm/left-pad");
  await page.getByRole("button", { name: "Check lines" }).click();
  await expect(page.getByText("Nothing written yet: 1 already in your journal.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("button", { name: "Import", exact: true })).toBeDisabled();
  await expect(page.getByText("No line here is new.")).toBeVisible();
});

test("import: a list copied out of a chat is read leniently; without items, the hint names the first line", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  const lines = page.getByLabel("Lines");
  await lines.fill("Here are my tools:");
  await expect(page.getByText('Put one repo URL or package name on each line. Line 1 starts with "Here".')).toBeVisible();
  await lines.fill("\\- pkg:npm/left-pad — verdict: fine\n* pkg:npm/chalk\n+ pkg:pypi/requests");
  await expect(page.getByText("3 items.")).toBeVisible();
  await page.getByRole("button", { name: "Check lines" }).click();
  await expect(page.getByText("Nothing written yet: 3 new.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "pkg:npm/left-pad", exact: true })).toBeVisible();
});

test("import: numbered lines, links and repeats; Paste an example fills the box; the Verdict syntax is one click away", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  const lines = page.getByLabel("Lines");
  await lines.fill("Here are my tools:\n1. pkg:npm/chalk\n2) pkg:pypi/requests\n• [chalk](https://www.npmjs.com/package/chalk)");
  await expect(page.getByText("3 items.")).toBeVisible();
  await page.getByRole("button", { name: "Check lines" }).click();
  await expect(page.getByText("Nothing written yet: 2 new, 1 skipped.")).toBeVisible(); // the heading isn't listed
  await expect(page.getByRole("row", { name: /\[chalk\].*skipped Line 2 names the same package\./ })).toBeVisible();
  await page.getByRole("button", { name: "Paste an example" }).click();
  await expect(lines).toHaveValue(/^https:\/\/github\.com\/microsoft\/playwright-cli\n/);
  await expect(page.getByText("3 items.")).toBeVisible();
  await page.getByText("Add your own Verdict on the same line").click();
  await expect(page.getByText(/verdict: fine for one-page PDFs/)).toBeVisible();
});

test.describe("import from a fake GitHub", () => {
  test.use({ fakeGithub: true });

  test("import: a bare URL with .git: Check shows 1 new; Import makes one inbox note", async ({ page, magpie }) => {
    await magpie.open(page);
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await page.getByLabel("Lines").fill("https://github.com/donnemartin/system-design-primer.git");
    await page.getByRole("button", { name: "Check lines" }).click();
    await expect(page.getByText("Nothing written yet: 1 new.")).toBeVisible();
    await expect(page.getByRole("row", { name: /system-design-primer\.git pkg:github\/donnemartin\/system-design-primer new/ })).toBeVisible();
    await page.getByRole("button", { name: "Import 1 line" }).click();
    await expect(page.getByText("1 created.")).toBeVisible();
    expect(readFileSync(magpie.note("github--donnemartin--system-design-primer.md"), "utf8")).toContain("status: inbox");
  });
});

test("conflict: a save against an old version gets 409; the banner reloads; nothing was overwritten", async ({ page, magpie }) => {
  await magpie.open(page);
  // Make every edit carry an old version, as if the file had changed since it was read.
  await page.route("**/api/note", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    await route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), version: "sha256:old" }) });
  });
  const file = magpie.note("github--egonex-ai--understand-anything.md");
  const before = readFileSync(file, "utf8");
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Verdict" }).fill("my Verdict");
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByText("This note changed on disk since you opened it.")).toBeVisible();
  expect(readFileSync(file, "utf8")).toBe(before);
  await page.unroute("**/api/note");
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page.getByRole("textbox", { name: "Verdict" })).toHaveValue("my Verdict");
  await page.getByRole("button", { name: /Save Verdict/ }).click();
  await expect(page.getByRole("status").getByText("Verdict saved")).toBeVisible();
  expect(readFileSync(file, "utf8")).toContain("## Verdict\nmy Verdict\n");
});

test("live: an edit in another editor shows the conflict banner while you write; Reload keeps your text", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Verdict" }).fill("mine");
  const file = magpie.note("github--egonex-ai--understand-anything.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("## My notes\n", "## My notes\nWritten in Obsidian.\n"));
  await expect(page.getByText("This note changed on disk since you opened it.")).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page.getByText("Written in Obsidian.")).toBeVisible();
  await page.getByRole("button", { name: /Save Verdict/ }).click();
  await expect(page.getByRole("status").getByText("Verdict saved")).toBeVisible();
  const text = readFileSync(file, "utf8");
  expect(text).toContain("Written in Obsidian.");
  expect(text).toContain("## Verdict\nmine\n");
});

test("live: a note added on disk appears in the list within 5 seconds", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  writeFileSync(magpie.note("npm--chalk.md"), renderNote({ id: "pkg:npm/chalk", name: "chalk", explored: "2026-10-06", kind: "library", tags: [], verdict: "fine for colours" }));
  await expect(page.getByRole("option", { name: /chalk/ })).toBeVisible({ timeout: 5_000 });
});

test("read-only: a note that can't be parsed shows the banner and no editor", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("option", { name: /npm--broken\.md/ }).click();
  await expect(page.getByRole("note")).toContainText("read-only");
  await expect(page.getByRole("button", { name: "Open in editor" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Write the Verdict|Edit/ })).toHaveCount(0);
});

test("palette: Ctrl/Cmd+K finds a note and runs an action; ? shows the keyboard map", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press(`${MOD}+k`);
  await page.keyboard.type("puppeteer");
  await page.getByRole("option", { name: /^puppeteer/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "puppeteer" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Project" })).toBeChecked();
  await page.keyboard.press(`${MOD}+k`);
  await page.keyboard.type("settings");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("palette: a word finds what magpie search finds, by name and by tag, in its order", async ({ page, magpie }) => {
  const { document } = runSearch({ query: "design", limit: 6 }, { home: magpie.home, env: { MAGPIE_HOME: magpie.journal }, cwd: magpie.project });
  const expected = document.results.map((r) => (r.type === "skill" ? `${r.skill} · ${r.name}` : r.name));
  expect(expected).toEqual(expect.arrayContaining(["VoltAgent/awesome-design-md", "Leonxlnx/taste-skill"])); // by name; tagged design
  await magpie.open(page);
  await page.keyboard.press(`${MOD}+k`);
  await page.keyboard.type("design");
  // Inside the palette: the inbox list behind it has the same note names.
  const notes = page.getByRole("dialog", { name: "Command palette" }).getByRole("group", { name: "Notes and skills" });
  await expect(notes.getByRole("option").locator(".label")).toHaveText(expected);
});

test("palette: no 'nothing matches' before the search answers; a failed search says why", async ({ page, magpie }) => {
  let answer: () => void = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/search?*", async (route) => {
    await answered;
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ query: "design", results: [], error: "The search index can't be read." }) });
  });
  await magpie.open(page);
  await page.keyboard.press(`${MOD}+k`);
  await page.keyboard.type("design");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette.getByText("Searching…")).toBeVisible();
  await expect(palette).not.toContainText("Nothing matches");
  answer();
  await expect(palette.getByText("The search index can't be read.")).toBeVisible();
  await expect(palette).not.toContainText("Nothing matches");
});

test("a scoped npm package is shown as people write it; the copied PURL stays encoded", async ({ page, magpie, context }) => {
  writeFileSync(magpie.note("npm--babel--core.md"), renderNote({ id: "pkg:npm/%40babel/core", name: "@babel/core", explored: "2026-10-06", kind: "library", tags: [], verdict: "fine", packages: ["pkg:npm/%40babel/core"] }));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("option", { name: /microsoft\/playwright-cli/ }).click();
  const note = page.getByRole("article");
  await expect(note.getByRole("list", { name: "Details" }).getByText("@playwright/cli", { exact: true })).toBeVisible();
  await expect(note).not.toContainText("%40");
  await page.getByRole("option", { name: /@babel\/core/ }).click();
  await expect(note.getByText("pkg:npm/@babel/core", { exact: true })).toBeVisible();
  await expect(note).not.toContainText("%40");
  await note.getByRole("button", { name: "Copy PURL" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("pkg:npm/%40babel/core");
});

test("a journal without tags.md: an empty state, and the starter list only on the user's click", async ({ page, magpie }) => {
  const tagList = join(magpie.journal, "tags.md");
  rmSync(tagList);
  await magpie.open(page);
  const tags = page.getByRole("navigation", { name: "Journals and screens" });
  await expect(tags.getByText("No tag list yet.")).toBeVisible();
  // The review form offers the same, instead of opening a file that isn't there.
  await page.keyboard.press("Enter");
  const form = page.getByRole("article");
  await expect(form.getByRole("button", { name: "Create tag list" })).toBeVisible();
  await expect(form.getByRole("button", { name: "Edit tag list" })).toHaveCount(0);
  expect(existsSync(tagList)).toBe(false);

  await tags.getByRole("button", { name: "Create tag list" }).click();
  await expect(tags.getByText("No tag list yet.")).toHaveCount(0);
  expect(readFileSync(tagList, "utf8")).toBe(STARTER_TAGS);
  await expect(form.getByRole("button", { name: "workflow" })).toBeVisible(); // a starter tag to pick
  await expect(form.getByRole("button", { name: "Edit tag list" })).toBeVisible();
});

test("a tags.md without tags: an empty state with 'Edit tag list', which opens tags.md", async ({ page, magpie }) => {
  const tagList = join(magpie.journal, "tags.md");
  writeFileSync(tagList, "# Tags\n\nNo tags yet.\n");
  const opened: unknown[] = [];
  // Don't start an editor on the test machine; record the request instead.
  await page.route("**/api/open", async (route) => {
    opened.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ opened: true, path: tagList }) });
  });
  await magpie.open(page);
  const nav = page.getByRole("navigation", { name: "Journals and screens" });
  await expect(nav.getByText("Your tag list is empty.")).toBeVisible();
  await expect(nav.getByText("No tag list yet.")).toHaveCount(0);
  await nav.getByRole("button", { name: "Edit tag list" }).click();
  await expect(page.getByText("Opened tags.md in your editor")).toBeVisible();
  expect(opened).toEqual([{ journal: "personal", tag_list: true }]);
  expect(readFileSync(tagList, "utf8")).toBe("# Tags\n\nNo tags yet.\n");
});

test("keyboard: j/k move the selection, g i and g s switch screens", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  const selected = page.getByRole("listbox", { name: "All notes" }).locator('[aria-selected="true"]');
  await expect(selected).toContainText("Egonex-AI");
  await page.keyboard.press("j");
  await expect(selected).toContainText("Leonxlnx/taste-skill");
  await page.keyboard.press("k");
  await expect(selected).toContainText("Egonex-AI");
  await page.keyboard.press("g");
  await page.keyboard.press("s");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("g");
  await page.keyboard.press("i");
  await expect(page.getByRole("listbox", { name: "Inbox" })).toBeVisible();
});

test("the first Tab reaches the skip link, which moves focus to the main pane", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.locator("body").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the main pane" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("the CSP holds: no violation while the app runs", async ({ page, magpie }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to/.test(message.text())) violations.push(message.text());
  });
  await magpie.open(page);
  await page.keyboard.press("Enter");
  await page.keyboard.press(`${MOD}+k`);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /All notes/ }).click();
  expect(violations).toEqual([]);
});

test("paths under the home directory show with ~, as magpie recall prints them: note view, Check a package, Settings, Suggest", async ({ page, magpie }) => {
  const shown = async () => page.locator("body").innerText();
  writeFileSync(join(magpie.project, "package.json"), JSON.stringify({ description: "Render PDF invoices" }));
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option").filter({ hasText: "pdfkit" }).click();
  await expect(page.getByRole("article").getByText(`~${sep}.magpie${sep}notes${sep}npm--pdfkit.md`)).toBeVisible();
  expect(await shown()).not.toContain(magpie.home);

  await page.getByRole("button", { name: "Check a package" }).click();
  await page.getByLabel("Packages").fill("pdfkit puppeteer");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText(`~${sep}.magpie${sep}notes${sep}npm--pdfkit.md`)).toBeVisible();
  expect(await shown()).not.toContain(magpie.home);

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText(`~${sep}.magpie`, { exact: true })).toBeVisible();
  expect(await shown()).not.toContain(magpie.home);

  await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
  await expect(page.getByText(/From the manifests and README in ~/)).toBeVisible();
  expect(await shown()).not.toContain(magpie.home);
});

test("the theme follows a system change while the app is open; Settings says what it shows; a chosen theme stays", async ({ page, magpie }) => {
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const canvas = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const [DARK, LIGHT] = ["rgb(14, 16, 18)", "rgb(250, 250, 249)"]; // --canvas, DESIGN.md
  await page.emulateMedia({ colorScheme: "dark" });
  await magpie.open(page);
  expect(await theme()).toBe("dark");
  await expect.poll(canvas).toBe(DARK);
  // macOS switched to Light with the app open (the macOS test, 2026-10-24).
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(theme).toBe("light");
  await expect.poll(canvas).toBe(LIGHT);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("radio", { name: "Same as the system" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Follows the system, which is light now.")).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.getByText("Follows the system, which is dark now.")).toBeVisible();
  await expect.poll(canvas).toBe(DARK);
  // A chosen theme stays whatever the system does.
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(page.getByText("Light, whatever the system uses.")).toBeVisible();
  await page.emulateMedia({ colorScheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await theme()).toBe("light");
  await expect.poll(canvas).toBe(LIGHT);
  await page.getByRole("radio", { name: "Same as the system" }).click();
  await expect.poll(canvas).toBe(DARK);
});

test("the favicon: the magpie mark, an SVG served by magpie ui", async ({ page, magpie }) => {
  await magpie.open(page);
  const href = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(href).toBeTruthy();
  const icon = await page.evaluate(async (url) => {
    const r = await fetch(url);
    return { status: r.status, type: r.headers.get("content-type") ?? "", text: await r.text() };
  }, href ?? "");
  expect(icon.status).toBe(200);
  expect(icon.type).toContain("image/svg+xml");
  expect(icon.text).toContain("<title");
});

test("suggest: what magpie suggest finds for this project, in its order; the in-use avoid note apart; a description instead", async ({ page, magpie }) => {
  writeFileSync(join(magpie.project, "package.json"), JSON.stringify({ description: "Let an agent test a web UI in the browser", dependencies: { pdfkit: "*" } }));
  const place = { home: magpie.home, env: { MAGPIE_HOME: magpie.journal }, cwd: magpie.project };
  const expected = runSuggest({ limit: 20 }, place).document;
  expect(expected.candidates.length).toBeGreaterThan(1);
  expect(expected.in_use_avoid.map((m) => m.id)).toEqual(["pkg:npm/pdfkit"]);
  await magpie.open(page);
  await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Suggest for this project" })).toBeVisible();
  const rows = page.getByRole("listbox", { name: "Suggestions" }).getByRole("option");
  await expect(rows).toHaveCount(expected.candidates.length + 1);
  for (const [i, c] of expected.candidates.entries()) {
    await expect(rows.nth(i)).toContainText(c.name);
    await expect(rows.nth(i)).toContainText(whyLine(c.why));
  }
  await expect(rows.last()).not.toContainText("Why:");
  await expect(rows.last()).toContainText("pdfkit");
  await expect(rows.last()).toContainText("In use, avoid");
  await expect(rows.last()).toContainText("avoid: async streams painful");
  // A candidate opens beside the list; the list stays.
  await rows.first().click();
  await expect(page.getByRole("heading", { level: 2, name: expected.candidates[0].name })).toBeVisible();
  await expect(rows).toHaveCount(expected.candidates.length + 1);

  const described = runSuggest({ description: "design system", limit: 20 }, place).document;
  await page.getByLabel("Describe what you need").fill("design system");
  await page.getByRole("main").getByRole("button", { name: "Suggest", exact: true }).click();
  await expect(page.getByText(`Looked for: ${described.keywords.join(", ")}`)).toBeVisible();
  await expect(rows).toHaveCount(suggestItems(described).filter((i) => !i.section).length);
  await expect(rows.first()).toContainText(described.candidates[0].name);
});

test("suggest: one row for a package in both journals; an in-use avoid note the need doesn't match only in the collapsed section", async ({ page, magpie }) => {
  // The project journal's puppeteer note says "default for PDF rendering in new projects".
  writeFileSync(magpie.note("npm--puppeteer.md"), renderNote({ id: "pkg:npm/puppeteer", name: "puppeteer", explored: "2026-10-01", kind: "library", tags: ["pdf"], verdict: "my own take: fine to render pdf" }));
  writeFileSync(magpie.note("npm--lodash.md"), renderNote({ id: "pkg:npm/lodash", name: "lodash", explored: "2026-10-01", kind: "library", tags: [], verdict: "avoid: use the language's own methods" }));
  writeFileSync(join(magpie.project, "package.json"), JSON.stringify({ dependencies: { lodash: "*" } }));
  await magpie.open(page);
  await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
  await page.getByLabel("Describe what you need").fill("render pdf");
  await page.getByRole("main").getByRole("button", { name: "Suggest", exact: true }).click();
  const rows = page.getByRole("listbox", { name: "Suggestions" }).getByRole("option");
  const puppeteer = rows.filter({ has: page.locator(".row-name", { hasText: /^puppeteer$/ }) }); // pdfkit's Verdict names it too
  await expect(puppeteer).toHaveCount(1);
  await expect(puppeteer).toContainText("npm · project · personal");
  await expect(puppeteer).toContainText("default for PDF rendering in new projects");
  await expect(rows.filter({ has: page.locator(".row-name", { hasText: /^lodash$/ }) })).toHaveCount(0);
  await expect(page.locator(".pane-count")).toHaveText(String(await rows.count()));
  // Opened, the row shows the project's note and names the personal one.
  await puppeteer.click();
  await expect(page.getByRole("region", { name: "Verdict" })).toContainText("default for PDF rendering in new projects");
  await expect(page.getByText("Your personal journal has a note on it too.")).toBeVisible();
  // The section: collapsed, counted; a row in it opens its note.
  const section = page.getByRole("group").filter({ hasText: "In this project but your notes say avoid (1)" });
  await expect(section.getByRole("button", { name: "lodash" })).toBeHidden();
  await page.getByText("In this project but your notes say avoid (1)").click();
  await section.getByRole("button", { name: "lodash" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "lodash" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Verdict" })).toContainText("avoid: use the language's own methods");
});

test("alternatives before an install: Check a package and Suggest name them; a resolved one opens its note, a missing one Add, an ambiguous one Search", async ({ page, magpie }) => {
  writeFileSync(magpie.note("npm--pdfkit.md"), PDFKIT.replace("status: reviewed\n", 'status: reviewed\nalternatives: ["[[github--microsoft--playwright-cli]]", "[[pypi--weasyprint]]", "[[zod]]"]\n'));
  for (const type of ["npm", "pypi"]) {
    writeFileSync(magpie.note(`${type}--zod.md`), renderNote({ id: `pkg:${type}/zod`, name: "zod", explored: "2026-10-04", kind: "library", tags: [], verdict: `the ${type} one` }));
  }
  writeFileSync(join(magpie.project, "package.json"), JSON.stringify({ description: "Let an agent test a web UI in the browser", dependencies: { pdfkit: "*" } }));
  await magpie.open(page);
  const search = page.getByRole("searchbox", { name: "Search notes" });

  // Check a package: an Alternatives row on the card.
  const check = async () => {
    await page.getByRole("button", { name: "Check a package" }).click();
    await page.getByLabel("Packages").fill("pdfkit");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    return page.getByRole("article", { name: "pdfkit" }).getByRole("group", { name: "Alternatives" });
  };
  let row = await check();
  await expect(row).toContainText("microsoft/playwright-cli: ");
  // A missing file stem opens Add with the PURL it stands for.
  const missing = row.getByRole("button", { name: /^pypi--weasyprint/ });
  await expect(missing).toHaveAttribute("title", "No note named “pypi--weasyprint” in this journal");
  await missing.click();
  await expect(page.getByRole("heading", { level: 1, name: "Add a note" })).toBeVisible();
  await expect(page.getByLabel("Package, PURL or GitHub URL")).toHaveValue("pkg:pypi/weasyprint");
  row = await check();
  const ambiguous = row.getByRole("button", { name: /^zod/ });
  await expect(ambiguous).toHaveAttribute("title", "Several notes are named “zod”");
  await expect(ambiguous).toHaveAccessibleName("zod (Several notes are named “zod”. Search for it.)");
  await ambiguous.click();
  await expect(search).toHaveValue("zod");
  row = await check();
  await row.getByRole("link", { name: "microsoft/playwright-cli" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "microsoft/playwright-cli" })).toBeVisible();

  // Suggest: the in-use avoid row gets an Instead line; candidates nothing extra.
  await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
  const rows = page.getByRole("listbox", { name: "Suggestions" }).getByRole("option");
  await expect(rows.last()).toContainText("In use, avoid");
  await expect(rows.last()).toContainText(/Instead: microsoft\/playwright-cli, pypi--weasyprint \(.*\), zod \(/); // (the words for screen readers)
  for (const candidate of await rows.filter({ hasNotText: "In use, avoid" }).all()) await expect(candidate).not.toContainText("Instead:");
  await rows.last().getByRole("button", { name: /^zod/ }).click();
  await expect(search).toHaveValue("zod");
  await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
  await rows.last().getByRole("link", { name: "microsoft/playwright-cli" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "microsoft/playwright-cli" })).toBeVisible();
});

test("suggest: a project with nothing to go on asks for a description", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
  await expect(page.getByText("Nothing to go on here: no package.json, pyproject.toml, Cargo.toml or README.")).toBeVisible();
  await expect(page.getByLabel("Describe what you need")).toBeFocused();
});

test("adopt: the note reaches the project journal only after the confirm; the install command shows; nothing is installed", async ({ page, magpie }) => {
  writeFileSync(join(magpie.project, "pnpm-lock.yaml"), "");
  const fine = PDFKIT.replace("avoid: async streams painful; use puppeteer", "fine for invoices");
  writeFileSync(magpie.note("npm--pdfkit.md"), fine);
  const before = readdirSync(magpie.project).sort();
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option").filter({ hasText: "pdfkit" }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await expect(page.getByText("The project journal is committed with the code; anyone who can read this repository can read this note.")).toBeVisible();
  expect(existsSync(magpie.note("npm--pdfkit.md", "project"))).toBe(false);
  await page.getByRole("button", { name: "Copy to the project journal" }).click();
  await expect(page.getByText("pnpm add pdfkit")).toBeVisible();
  await expect(page.getByRole("status").getByText("Copied to the project journal")).toBeVisible();
  expect(readFileSync(magpie.note("npm--pdfkit.md", "project"), "utf8")).toBe(fine.replace(/\n---\n/, `\nadopted: ${today()}\n---\n`));
  expect(readdirSync(magpie.project).sort()).toEqual(before);
  await page.getByRole("button", { name: "Open the project's note" }).click();
  await expect(page.getByRole("radio", { name: "Project" })).toBeChecked();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy to this project" })).toHaveCount(0);
});

test("project journal: without .magpie, the Project switch explains it in one sentence; copying a note starts it; a project note says who reads it", async ({ page, magpie }) => {
  removeFolder(join(magpie.project, ".magpie"));
  await magpie.open(page);
  await page.getByRole("radio", { name: "Project" }).click();
  for (const screen of [/Inbox/, /All notes/]) {
    await page.getByRole("button", { name: screen }).click();
    await expect(page.getByText(SHARED_NOTES_OFF)).toBeVisible();
    // The fixture's .git is an empty folder: git answers nothing, so no name.
    await expect(page.getByRole("button", { name: "Turn on shared notes for this repository" })).toBeVisible();
  }

  await page.getByRole("radio", { name: "Personal" }).click();
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option").filter({ hasText: "pdfkit" }).click();
  await expect(page.getByText("Project journal, shared with this repository's contributors")).toHaveCount(0);
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await page.getByRole("button", { name: "Turn on shared notes and copy" }).click();
  await page.getByRole("button", { name: "Open the project's note" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  await expect(page.getByText("Project journal, shared with this repository's contributors")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Turn on shared notes/ })).toHaveCount(0);
});

test("copy to this project before shared notes are on: the same sentence and a confirm; nothing written before it; then the journal and the note", async ({ page, magpie }) => {
  removeFolder(join(magpie.project, ".magpie"));
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option").filter({ hasText: "pdfkit" }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  const panel = page.getByRole("group", { name: "Copy to this project" });
  await expect(panel).toContainText(SHARED_NOTES_OFF);
  expect(existsSync(join(magpie.project, ".magpie"))).toBe(false);
  // Cancel writes nothing.
  await panel.getByRole("button", { name: "Cancel" }).click();
  expect(existsSync(join(magpie.project, ".magpie"))).toBe(false);
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await panel.getByRole("button", { name: "Turn on shared notes and copy" }).click();
  await expect(page.getByRole("status").getByText("Shared notes are on. The note is copied. Commit and push .magpie/ so your team gets them.")).toBeVisible();
  for (const file of [".gitignore", "tags.md", join("notes", "npm--pdfkit.md")]) expect(existsSync(join(magpie.project, ".magpie", file)), file).toBe(true);
  await page.getByRole("button", { name: "Open the project's note" }).click();
  await expect(page.getByRole("radio", { name: "Project" })).toBeChecked();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
});

// The button creates what note --to project creates, and stays in the Project journal.
test("project journal: Turn on shared notes creates .magpie/ with notes/, tags.md and .gitignore, and shows Project", async ({ page, magpie }) => {
  removeFolder(join(magpie.project, ".magpie"));
  await magpie.open(page);
  await page.getByRole("radio", { name: "Project" }).click();
  await page.getByRole("button", { name: "Turn on shared notes for this repository" }).click();
  await expect(page.getByRole("status").getByText(TURNED_ON)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Turn on shared notes/ })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "Project" })).toBeChecked();
  expect(readdirSync(join(magpie.project, ".magpie")).sort()).toEqual([".gitignore", "notes", "tags.md"]);
  expect(readFileSync(join(magpie.project, ".magpie", ".gitignore"), "utf8")).toBe(".cache/\n.trash/\n");
});

// The repository's identity and sharing line, with a real git repository in the fixture (no network:
// the remote is only a name). Skipped without git on PATH.
const hasGit = (() => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function realRepository({ project, server }: { project: string; server: { path: string } }) {
  // The app hides the repository when git fails; say so here rather than as a missing link.
  expect(gitOnPath(server.path), `git isn't on magpie ui's PATH: ${server.path}`).toBe(true);
  removeFolder(join(project, ".git")); // the fixture's empty fence
  removeFolder(join(project, ".magpie"));
  const env = { ...process.env, GIT_CEILING_DIRECTORIES: dirname(project) };
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: project, env, stdio: "ignore" });
  git("init", "-q");
  git("remote", "add", "origin", "https://someone:FAKE-token-123@github.com/acme/widget.git");
  return git;
}

test.describe("the repository", () => {
  test.skip(!hasGit, "git isn't on PATH");

  test("an empty repository: its name, host and link, never the credentials; the shared-notes sentence and button", async ({ page, magpie }) => {
    realRepository(magpie);
    await magpie.open(page);
    await page.getByRole("radio", { name: "Project" }).click();
    const repository = page.locator(".repository");
    await expect(repository.getByRole("link", { name: "acme/widget" })).toHaveAttribute("href", "https://github.com/acme/widget");
    await expect(repository).toContainText("github.com");
    await expect(page.getByText(SHARED_NOTES_OFF)).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn on shared notes for acme/widget" })).toBeVisible();
    expect(await page.content()).not.toContain("FAKE-token");
  });

  test("after the click: the toast stays until dismissed, the line says not committed; after a commit, committed", async ({ page, magpie }) => {
    const git = realRepository(magpie);
    await magpie.open(page);
    await page.getByRole("radio", { name: "Project" }).click();
    await page.getByRole("button", { name: "Turn on shared notes for acme/widget" }).click();
    const toast = page.getByRole("status").getByText(TURNED_ON);
    await expect(toast).toBeVisible();
    const repository = page.locator(".repository");
    await expect(repository).toContainText("2 shared note files aren't committed yet, so your team can't see them."); // .gitignore and tags.md
    await page.waitForTimeout(4500); // longer than a plain toast stays
    await expect(toast).toBeVisible();
    await page.getByRole("status").getByRole("button", { name: "Dismiss" }).click();
    await expect(toast).toHaveCount(0);

    git("add", ".magpie");
    git("commit", "-q", "-m", "Turn on shared notes");
    // The line is asked again when the Project view opens: never polled.
    await page.getByRole("radio", { name: "Personal" }).click();
    await page.getByRole("radio", { name: "Project" }).click();
    await expect(repository).toContainText("Shared notes are committed.");
  });
});

test("adopt: a note whose Verdict says to avoid is copied, with no install command", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option").filter({ hasText: "pdfkit" }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await page.getByRole("button", { name: "Copy to the project journal" }).click();
  await expect(page.getByText("Your note says to avoid pdfkit; no install command.")).toBeVisible();
  await expect(page.getByText("npm install pdfkit")).toHaveCount(0);
  expect(existsSync(magpie.note("npm--pdfkit.md", "project"))).toBe(true);
});

test("adopt: a repository note with one package gets its command; with several, one per package to choose from", async ({ page, magpie }) => {
  writeFileSync(magpie.note("github--acme--tool.md"), renderNote({ id: "pkg:github/acme/tool", name: "acme/tool", explored: "2026-10-01", kind: "cli", tags: [], verdict: "fine", packages: ["pkg:npm/acme-tool", "pkg:cargo/acme-tool"] }));
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  const notes = page.getByRole("listbox", { name: "All notes" });
  await notes.getByRole("option", { name: /^microsoft\/playwright-cli / }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await page.getByRole("button", { name: "Copy to the project journal" }).click();
  await expect(page.getByText("npm install @playwright/cli")).toBeVisible();

  await notes.getByRole("option", { name: /^acme\/tool / }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await page.getByRole("button", { name: "Copy to the project journal" }).click();
  await expect(page.getByText("This repository publishes 2 packages; install the one you need:")).toBeVisible();
  await expect(page.getByText("npm install acme-tool")).toBeVisible();
  await expect(page.getByText("cargo add acme-tool")).toBeVisible();
});

// §3: a package the project already has a note on: the note view names it, and Copy to this project
// says so and opens that note, copying nothing.
test("copy to this project: a note the project already has is named in both views, and copying opens it instead", async ({ page, magpie }) => {
  const team = readFileSync(magpie.note("npm--puppeteer.md", "project"), "utf8");
  writeFileSync(magpie.note("npm--puppeteer.md"), renderNote({ id: "pkg:npm/puppeteer", name: "puppeteer", explored: "2026-10-01", kind: "library", tags: [], verdict: "my own take" }));
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^puppeteer / }).click();
  await expect(page.getByText("This project's journal has a note on it too.")).toBeVisible();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await expect(page.getByRole("status").getByText("This project already has a note on puppeteer")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Project" })).toBeChecked();
  await expect(page.getByRole("region", { name: "Verdict" })).toContainText("default for PDF rendering in new projects");
  await expect(page.getByText("Your personal journal has a note on it too.")).toBeVisible();
  await page.getByRole("button", { name: "Open your note" }).click();
  await expect(page.getByRole("radio", { name: "Personal" })).toBeChecked();
  await expect(page.getByRole("region", { name: "Verdict" })).toContainText("my own take");
  expect(readFileSync(magpie.note("npm--puppeteer.md", "project"), "utf8")).toBe(team);
});

test("copy to this project: copy, the note appears under Project; copying again opens the existing note", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^pdfkit / }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await page.getByRole("button", { name: "Copy to the project journal" }).click();
  await expect(page.getByRole("status").getByText("Copied to the project journal")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("radio", { name: "Project" }).click();
  await page.getByRole("button", { name: /All notes/ }).click();
  await expect(page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^pdfkit / })).toBeVisible();
  const copied = readFileSync(magpie.note("npm--pdfkit.md", "project"), "utf8");
  await page.getByRole("radio", { name: "Personal" }).click();
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^pdfkit / }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await expect(page.getByRole("status").getByText("This project already has a note on pdfkit")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Project" })).toBeChecked();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
  expect(readFileSync(magpie.note("npm--pdfkit.md", "project"), "utf8")).toBe(copied);
});

// §4: the app never names --type. Without a manifest, npm is preselected; with two manifests, a bare
// name is ambiguous and the message points at the field.
test("add: without a manifest the type field preselects npm; when it can't settle a name, the message points at the field", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Type of a bare name")).toHaveValue("npm");
  await page.getByLabel("Package, PURL or GitHub URL").fill("lodash");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("region", { name: "Preview" })).toContainText("pkg:npm/lodash");

  writeFileSync(join(magpie.project, "package.json"), "{}");
  writeFileSync(join(magpie.project, "pyproject.toml"), "");
  await page.reload();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Type of a bare name")).toHaveValue("");
  await page.getByLabel("Package, PURL or GitHub URL").fill("lodash");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("lodash could be npm, pypi. Choose its type above.")).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("--type");
});

// Delete note (decision 0037): the note moves to the journal's .trash/; nothing else changes.
const STAMPED = /^npm--pdfkit\.\d{8}-\d{6}Z\.md$/;
const trashed = (magpie: { journal: string }) => (existsSync(join(magpie.journal, ".trash")) ? readdirSync(join(magpie.journal, ".trash")) : []);

async function openPdfkit(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: /All notes/ }).click();
  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^pdfkit / }).click();
  await expect(page.getByRole("heading", { level: 2, name: "pdfkit" })).toBeVisible();
}

test("delete: the dialog names the journal and the trash folder; Move to trash moves the file; the list, the count and the pane move on", async ({ page, magpie }) => {
  await magpie.open(page);
  await openPdfkit(page);
  const all = page.getByRole("button", { name: /^All notes, \d+ notes$/ });
  const before = Number((await all.getAttribute("aria-label"))?.match(/(\d+) notes/)?.[1]);
  const names = await page.getByRole("listbox", { name: "All notes" }).getByRole("option").allInnerTexts();
  await page.getByRole("button", { name: "Delete note" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Move pdfkit to the trash?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect(dialog).toContainText(`It moves from your personal journal to its trash folder, ~${sep}.magpie${sep}.trash.`);
  await expect(dialog.getByRole("button", { name: "Move to trash" })).toBeEnabled();
  await expect(dialog).not.toContainText("link"); // no note links to it: nothing about links
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await dialog.getByRole("button", { name: "Move to trash" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status").getByText("Moved pdfkit to the trash")).toBeVisible();
  expect(existsSync(magpie.note("npm--pdfkit.md"))).toBe(false);
  const [file] = trashed(magpie);
  expect(file).toMatch(STAMPED);
  expect(readFileSync(join(magpie.journal, ".trash", file), "utf8")).toBe(PDFKIT);
  await expect(page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^pdfkit / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: `All notes, ${before - 1} notes` })).toBeVisible();
  // The next row in the list opens.
  const at = names.findIndex((n) => n.startsWith("pdfkit"));
  const next = (names[at + 1] ?? names[at - 1]).split("\n")[0];
  await expect(page.locator(".note-head h2")).toHaveText(next);
});

test("delete: the dialog lists the notes that link to it, as links; after the move they show the link as unresolved and stay as they were", async ({ page, magpie }) => {
  const puppeteer = renderNote({ id: "pkg:npm/puppeteer", name: "puppeteer", explored: "2026-10-04", kind: "library", tags: [], verdict: "prints HTML to PDF", myNotes: "Replaced [[pdfkit]] for invoices." });
  const pdfLib = renderNote({ id: "pkg:npm/pdf-lib", name: "pdf-lib", explored: "2026-10-04", kind: "library", tags: [], verdict: "edits existing PDFs" }).replace("status: reviewed\n", 'status: reviewed\nalternatives: ["[[npm--pdfkit]]"]\n');
  writeFileSync(magpie.note("npm--puppeteer.md"), puppeteer);
  writeFileSync(magpie.note("npm--pdf-lib.md"), pdfLib);
  await magpie.open(page);
  await openPdfkit(page);
  await page.getByRole("button", { name: "Delete note" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Move pdfkit to the trash?" });
  await expect(dialog).toContainText("2 notes link to it. Those links will show as unresolved; the notes stay as they are.");
  await expect(dialog.getByRole("listitem")).toHaveText(["pdf-libas an alternative", "puppeteerin My notes"]);
  await expect(dialog.getByRole("link", { name: "puppeteer" })).toBeVisible();
  await dialog.getByRole("button", { name: "Move to trash" }).click();
  await expect(page.getByRole("status").getByText("Moved pdfkit to the trash")).toBeVisible();

  await page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^puppeteer / }).click();
  await expect(page.getByRole("region", { name: "My notes" }).getByRole("button", { name: /^pdfkit/ })).toHaveAttribute("title", "No note named “pdfkit” in this journal");
  expect(readFileSync(magpie.note("npm--puppeteer.md"), "utf8")).toBe(puppeteer);
  expect(readFileSync(magpie.note("npm--pdf-lib.md"), "utf8")).toBe(pdfLib);
});

test("delete: Esc and Cancel close the dialog, nothing moves, and focus returns to Delete note", async ({ page, magpie }) => {
  await magpie.open(page);
  await openPdfkit(page);
  const remove = page.getByRole("button", { name: "Delete note" });
  const dialog = page.getByRole("alertdialog", { name: "Move pdfkit to the trash?" });
  await remove.click();
  await expect(dialog.getByRole("button", { name: "Move to trash" })).toBeEnabled();
  await page.keyboard.press("j"); // the list behind doesn't move
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  await expect(page.locator(".note-head h2")).toHaveText("pdfkit");
  await remove.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  expect(readFileSync(magpie.note("npm--pdfkit.md"), "utf8")).toBe(PDFKIT);
  expect(trashed(magpie)).toEqual([]);
});

test("delete: an unsaved Verdict edit goes with the note; leaving the page no longer asks", async ({ page, magpie }) => {
  const asks = () => page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  await magpie.open(page);
  await openPdfkit(page);
  await page.keyboard.press("e");
  await page.getByRole("textbox", { name: "Verdict" }).fill("an edit never saved");
  expect(await asks()).toBe(true);
  await page.getByRole("button", { name: "Delete note" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Move to trash" }).click();
  await expect(page.getByRole("status").getByText("Moved pdfkit to the trash")).toBeVisible();
  expect(await asks()).toBe(false);
});

test("delete: Undo puts the file back under its name, as it was", async ({ page, magpie }) => {
  await magpie.open(page);
  await openPdfkit(page);
  await page.getByRole("button", { name: "Delete note" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Move to trash" }).click();
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("status").getByText("Restored pdfkit")).toBeVisible();
  expect(readFileSync(magpie.note("npm--pdfkit.md"), "utf8")).toBe(PDFKIT);
  expect(trashed(magpie)).toEqual([]);
  await expect(page.getByRole("listbox", { name: "All notes" }).getByRole("option", { name: /^pdfkit / })).toHaveCount(1);
  await expect(page.getByRole("status").getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("delete: Undo after a new note took the name says so and leaves the file in the trash", async ({ page, magpie }) => {
  await magpie.open(page);
  await openPdfkit(page);
  await page.getByRole("button", { name: "Delete note" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Move to trash" }).click();
  await expect(page.getByRole("status").getByText("Moved pdfkit to the trash")).toBeVisible();
  const fresh = PDFKIT.replace("avoid: async streams painful; use puppeteer", "a new take");
  writeFileSync(magpie.note("npm--pdfkit.md"), fresh);
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  const [file] = trashed(magpie);
  await expect(page.getByRole("alert")).toContainText(`A note named npm--pdfkit.md is in notes/ now, so pdfkit stays in the trash: ~${sep}.magpie${sep}.trash${sep}${file}`);
  expect(readFileSync(magpie.note("npm--pdfkit.md"), "utf8")).toBe(fresh);
  expect(readFileSync(join(magpie.journal, ".trash", file), "utf8")).toBe(PDFKIT);
  await page.getByRole("alert").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("delete: a note that changed on disk since it was opened isn't moved; the conflict banner shows", async ({ page, magpie }) => {
  await magpie.open(page);
  await openPdfkit(page);
  await page.getByRole("button", { name: "Delete note" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Move pdfkit to the trash?" });
  await expect(dialog.getByRole("button", { name: "Move to trash" })).toBeEnabled();
  const changed = PDFKIT.replace("## My notes\n", "## My notes\nchanged in another editor\n");
  writeFileSync(magpie.note("npm--pdfkit.md"), changed);
  await dialog.getByRole("button", { name: "Move to trash" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("This note changed on disk since you opened it.")).toBeVisible();
  expect(readFileSync(magpie.note("npm--pdfkit.md"), "utf8")).toBe(changed);
  expect(trashed(magpie)).toEqual([]);
});

test("delete: the note is gone from search, the graph and Check a package", async ({ page, magpie }) => {
  await magpie.open(page);
  await openPdfkit(page);
  await page.getByRole("button", { name: "Delete note" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Move to trash" }).click();
  await expect(page.getByRole("status").getByText("Moved pdfkit to the trash")).toBeVisible();

  await page.keyboard.press("/");
  await page.getByRole("searchbox", { name: "Search notes" }).fill("pdfkit");
  await expect(page.getByText("No notes match")).toBeVisible();
  await expect(page.getByRole("listbox", { name: "Search results" }).getByRole("option", { name: /^pdfkit/ })).toHaveCount(0);

  await page.getByRole("navigation").getByRole("button", { name: "Graph" }).click();
  const find = page.getByRole("combobox", { name: "Find a note or tag in the graph" });
  await find.fill("taste");
  await expect(page.getByRole("listbox", { name: "Matching notes and tags" }).getByRole("option")).toHaveCount(1);
  await find.fill("pdfkit");
  await expect(page.getByRole("listbox", { name: "Matching notes and tags" })).toHaveCount(0);

  await page.getByRole("button", { name: "Check a package" }).click();
  await page.getByLabel("Packages").fill("pdfkit");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText(": no note in your journals. The hook stays silent.")).toBeVisible();
});

test.describe("2,000 notes", () => {
  test.use({ generated: 2000 });
  // From the URL magpie ui printed to the first rows on screen. The budget is for a warm cache, as
  // for search and recall (spec §7); the cold first run, which builds the note-list cache, is reported.
  test("first render under 1 s with a warm cache, with only the visible rows in the DOM", async ({ page, magpie }, info) => {
    const firstRow = page.getByRole("listbox", { name: "Inbox" }).getByRole("option").first();
    let started = Date.now();
    await page.goto(magpie.server.url);
    await expect(firstRow).toBeVisible();
    const cold = Date.now() - started;
    await expect(page.getByRole("button", { name: "All notes, 2000 notes" })).toBeVisible();
    // The first note open too: its links come from the link cache, which this run builds.
    await expect(page.locator("#note-title")).toBeVisible();

    // The printed URL works once: the warm load is a new load of / with the session cookie.
    await page.goto("about:blank");
    started = Date.now();
    await page.goto(new URL("/", magpie.server.url).href);
    await expect(firstRow).toBeVisible();
    const warm = Date.now() - started;
    info.annotations.push({ type: "first render, 2,000 notes", description: `warm cache ${warm} ms; cold ${cold} ms` });
    console.log(`first render with 2,000 notes: warm cache ${warm} ms; cold (building the cache) ${cold} ms`);
    recordTimings({ "first render, cold": { ms: cold, budget: null }, "first render, warm": { ms: warm, budget: 1000 } });

    await page.getByRole("button", { name: /All notes/ }).click();
    expect(await page.getByRole("option").count()).toBeLessThan(40);
    expect(warm).toBeLessThan(1000);
  });
});
