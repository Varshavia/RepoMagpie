// Screenshots of every screen and state in dark and light, for pull requests (docs/ui.md §11). They
// go to .scratch/screens/. Run with SCREENS=1; skipped otherwise, so CI stays fast. The journal is
// the screens one: the example notes and a few real-looking npm notes (journal.ts).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { removeFolder } from "../../src/core/copy-folder.ts";
import { expect, test } from "./fixtures.ts";
import { BROKEN, BROKEN_FILE } from "./journal.ts";

const OUT = fileURLToPath(new URL("../../.scratch/screens/", import.meta.url));

test.skip(!process.env.SCREENS, "Set SCREENS=1 to take screenshots.");
test.use({ screens: true });

const shoot = async (page: Page, name: string) => {
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.screenshot({ path: `${OUT}${name}-${scheme}.png` });
  }
};

const allNotes = (page: Page) => page.getByRole("button", { name: /All notes/ }).click();

test("inbox review", async ({ page, magpie }) => {
  await magpie.open(page);
  await expect(page.getByRole("listbox", { name: "Inbox" })).toBeVisible();
  await page.keyboard.press("Enter");
  // The first inbox note is Egonex-AI/Understand-Anything.
  await expect(page.getByRole("heading", { level: 2, name: "Egonex-AI/Understand-Anything" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Verdict" })).toBeFocused();
  await page.keyboard.type("Use when entering a large unfamiliar codebase; overkill for small repos with a good README.");
  await shoot(page, "01-inbox-review");
});

test("note view", async ({ page, magpie }) => {
  await magpie.open(page);
  await allNotes(page);
  await page.getByRole("option", { name: /vercel-labs\/agent-skills/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "vercel-labs/agent-skills" })).toBeVisible();
  await shoot(page, "02-note-view");
});

test("links: a resolved link, an unresolved one, the [[ autocomplete and Linked from", async ({ page, magpie }) => {
  await magpie.open(page);
  await allNotes(page);
  await page.getByRole("option", { name: /^zod/ }).click();
  await expect(page.getByRole("region", { name: "Related" }).getByRole("link", { name: "commander" })).toBeVisible();
  await page.getByRole("region", { name: "Related" }).scrollIntoViewIfNeeded();
  await shoot(page, "18-links-resolved");
  await page.getByRole("option", { name: /^pdfkit/ }).click();
  await expect(page.getByRole("region", { name: "My notes" }).getByRole("button", { name: /^puppeteer/ })).toBeVisible();
  await page.getByRole("button", { name: "Edit Related" }).click();
  await page.getByRole("textbox", { name: "Related" }).pressSequentially("- [[v");
  await expect(page.getByRole("listbox", { name: "Notes to link" })).toBeVisible();
  await shoot(page, "19-links-unresolved-and-autocomplete");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByRole("option", { name: /^commander/ }).click();
  await page.getByRole("region", { name: "Linked from" }).scrollIntoViewIfNeeded();
  await shoot(page, "20-linked-from");
});

test("search", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("/");
  await page.keyboard.type("skills");
  await page.getByRole("listbox", { name: "Search results" }).getByRole("option").first().click();
  await expect(page.getByRole("article")).toBeVisible();
  await shoot(page, "03-search");
});

test("command palette", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("design");
  // Inside the palette: the inbox list behind it has the same note.
  await expect(page.getByRole("dialog", { name: "Command palette" }).getByRole("option", { name: /awesome-design-md/ })).toBeVisible();
  await shoot(page, "04-palette");
});

test("add with preview", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("pkg:npm/left-pad");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("region", { name: "Preview" })).toBeVisible();
  await page.getByLabel(/^Verdict/).fill("avoid: use String.prototype.padStart");
  await shoot(page, "05-add");
});

test("import check", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByLabel("Lines").fill("- pkg:npm/left-pad — verdict: avoid; use padStart\n- pkg:npm/pdfkit — verdict: fine\n- pkg:pypi/requests — use: HTTP in scripts | avoid: async code\n- not a package!");
  await page.getByRole("button", { name: "Check lines" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await shoot(page, "06-import");
});

test("settings", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText("Not set.")).toBeVisible();
  await shoot(page, "07-settings");
});

test("check a package", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Check a package" }).click();
  await page.getByLabel("Packages").fill("pdfkit puppeteer left-pad");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("In Claude Code, Gemini CLI and Antigravity CLI, the hook asks you first.")).toBeVisible();
  await expect(page.getByText("The install goes ahead; in Claude Code, Codex CLI and Gemini CLI, the hook shows this note to the agent.")).toBeVisible();
  await expect(page.getByText("no note in your journals. The hook stays silent.")).toBeVisible();
  await shoot(page, "08-check-package");
});

test("read-only note", async ({ page, magpie }) => {
  writeFileSync(magpie.note(BROKEN_FILE), BROKEN);
  await magpie.open(page);
  await allNotes(page);
  await page.getByRole("option", { name: /npm--broken\.md/ }).click();
  await expect(page.getByRole("note")).toBeVisible();
  await shoot(page, "09-read-only");
});

test("conflict", async ({ page, magpie }) => {
  await magpie.open(page);
  await expect(page.getByRole("listbox", { name: "Inbox" }).getByRole("option").first()).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Verdict" })).toBeFocused();
  await page.keyboard.type("my unsaved Verdict");
  const file = magpie.note("github--egonex-ai--understand-anything.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("## My notes\n", "## My notes\nEdited in another editor.\n"));
  await expect(page.getByText("This note changed on disk since you opened it.")).toBeVisible({ timeout: 10_000 });
  await shoot(page, "10-conflict");
});

test.describe("an empty journal", () => {
  test.use({ empty: true });
  test("empty inbox", async ({ page, magpie }) => {
    await magpie.open(page);
    await expect(page.getByText("Your inbox is empty.")).toBeVisible();
    await shoot(page, "11-empty-inbox");
  });
  test("search, nothing to list", async ({ page, magpie }) => {
    await magpie.open(page);
    await page.keyboard.press("/");
    await expect(page.getByText("No notes in your journals yet.", { exact: false })).toBeVisible();
    await shoot(page, "22-search-empty-journal");
  });
});

test("search: an empty query lists the notes; a filter that hides the match says so", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.keyboard.press("/");
  await expect(page.getByRole("listbox", { name: "Search results" }).getByRole("option").first()).toBeVisible();
  await shoot(page, "23-search-browse");
  await page.keyboard.type("understand");
  await page.getByRole("radio", { name: "Reviewed" }).click();
  await expect(page.getByRole("button", { name: "Show inbox notes" })).toBeVisible();
  await shoot(page, "24-search-status-hides");
});

test.describe("no project", () => {
  test.use({ noProject: true });
  test("search: nothing matches, and no project is named", async ({ page, magpie }) => {
    await magpie.open(page);
    await page.keyboard.press("/");
    await page.keyboard.type("nothing-matches-this");
    await expect(page.getByText("No notes match “nothing-matches-this”. Try other words.")).toBeVisible();
    await shoot(page, "25-search-no-match-no-project");
  });

  // The project switcher (decision 0070): the Project view outside a repository, then its menu with
  // two recent projects, one of them gone, after a wrong path.
  test("project switcher: no project, then the menu", async ({ page, magpie }) => {
    mkdirSync(join(magpie.home, "code", "gone", ".git"), { recursive: true });
    await magpie.open(page);
    await page.getByRole("radio", { name: "Project" }).click();
    await expect(page.getByRole("heading", { name: "Open a project" })).toBeVisible();
    await shoot(page, "27-project-switcher-no-project");
    const field = page.getByRole("textbox", { name: "Open a folder" });
    for (const folder of [join(magpie.home, "code", "gone"), magpie.project]) {
      await field.fill(folder);
      await page.getByRole("button", { name: "Open", exact: true }).click();
      await expect(page.getByRole("button", { name: "Switch project" })).toBeVisible();
      if (folder === magpie.project) break;
      await page.getByRole("button", { name: "Switch project" }).click();
    }
    removeFolder(join(magpie.home, "code", "gone"));
    await page.getByRole("button", { name: "Switch project" }).click();
    await page.getByRole("textbox", { name: "Open a folder" }).fill(process.platform === "win32" ? "C:\\code\\checkout-old" : "/code/checkout-old"); // no machine's own path in a picture
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByText("not found")).toBeVisible();
    await shoot(page, "28-project-switcher-menu");
  });
});

test("connection lost", async ({ page, magpie }) => {
  await magpie.open(page);
  await expect(page.getByRole("listbox", { name: "Inbox" })).toBeVisible();
  await magpie.server.stop();
  await expect(page.getByText("Lost the connection to repomagpie ui.")).toBeVisible({ timeout: 10_000 });
  await shoot(page, "12-connection-lost");
});

test("narrow window: one pane at a time", async ({ page, magpie }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await magpie.open(page);
  await allNotes(page);
  await page.getByRole("option", { name: /pdfkit/ }).click();
  await expect(page.getByRole("button", { name: "Back to the list" })).toBeVisible();
  await shoot(page, "13-narrow");
});

test("no tag list", async ({ page, magpie }) => {
  rmSync(join(magpie.journal, "tags.md"));
  await magpie.open(page);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article").getByRole("button", { name: "Create tag list" })).toBeVisible();
  await shoot(page, "14-no-tag-list");
});

test("suggest for this project", async ({ page, magpie }) => {
  writeFileSync(join(magpie.project, "package.json"), JSON.stringify({ description: "Let an agent test a web UI in the browser", keywords: ["agent-skills", "testing"], dependencies: { pdfkit: "*" }, devDependencies: { "@playwright/test": "*" } }));
  writeFileSync(join(magpie.project, "README.md"), "# Checkout tests\n\nEnd-to-end tests for the checkout, written and run by a coding agent.\n");
  await magpie.open(page);
  await page.getByRole("navigation").getByRole("button", { name: "Suggest" }).click();
  const rows = page.getByRole("listbox", { name: "Suggestions" }).getByRole("option");
  await expect(rows.last()).toContainText("In use, avoid");
  await rows.first().click();
  await expect(page.getByRole("article").getByRole("heading", { level: 2 })).toBeVisible();
  await shoot(page, "15-suggest");
});

test("adopt to project", async ({ page, magpie }) => {
  writeFileSync(join(magpie.project, "package.json"), "{}");
  await magpie.open(page);
  await allNotes(page);
  await page.getByRole("option", { name: /^zod / }).click();
  await page.getByRole("button", { name: "Copy to this project" }).click();
  await expect(page.getByText("anyone who can read this repository can read this note.")).toBeVisible();
  await shoot(page, "16-adopt-confirm");
  await page.getByRole("button", { name: "Copy to the project journal" }).click();
  await expect(page.getByText("npm install zod")).toBeVisible();
  await shoot(page, "17-adopt-done");
});

// The README's journal, so the labels can be checked by eye on a graph of its size (decision 0044).
test.describe("discover", () => {
  test.use({ fakeGithub: true });
  test("discover: results, one added, one in the journal", async ({ page, magpie }) => {
    await magpie.open(page);
    await page.getByRole("button", { name: "Discover", exact: true }).click();
    await shoot(page, "20-discover-first-visit");
    await page.getByRole("searchbox", { name: "Words" }).fill("design system");
    await page.getByRole("searchbox", { name: "Words" }).press("Enter");
    await page.getByRole("button", { name: "Show", exact: true }).click(); // the lists and courses, with the note's awesome-list
    await expect(page.getByText("In your personal journal")).toBeVisible();
    await page.getByRole("button", { name: "Add google-labs-code/design.md to your inbox" }).click();
    await expect(page.getByRole("link", { name: "Added" })).toBeFocused();
    await page.getByRole("checkbox", { name: "Select radix-ui/primitives" }).check();
    await shoot(page, "21-discover-results");
  });
  test("import: a bare URL checked", async ({ page, magpie }) => {
    await magpie.open(page);
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await page.getByLabel("Lines").fill("https://github.com/donnemartin/system-design-primer.git");
    await page.getByRole("button", { name: "Check lines" }).click();
    await expect(page.getByText("Nothing written yet: 1 new.")).toBeVisible();
    await shoot(page, "26-import-bare-url");
  });
});

test.describe("graph", () => {
  test.use({ showcase: true });

  test("graph: labels, tags on one note hidden and shown", async ({ page, magpie }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await magpie.open(page);
    await page.getByRole("button", { name: "Graph", exact: true }).click();
    await expect(page.locator(".graph-canvas")).toHaveAttribute("data-settled", "true", { timeout: 10_000 });
    await shoot(page, "20-graph-labels");
    await page.getByRole("group", { name: "Draw" }).getByRole("checkbox", { name: "Tags on one note" }).check();
    await shoot(page, "21-graph-labels-one-note-tags");
  });
});
