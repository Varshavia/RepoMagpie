// Hugging Face models and datasets in the app (decision 0073, docs/ui.md §7): Add takes a model's URL
// and an owner/name with the dataset type; the note page shows the Hub's fields; lists show the type.
// huggingface.co answers from the recorded Hub (fake-github.ts), so nothing leaves the machine.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures.ts";

test.use({ fakeGithub: true });

test("Add a model by URL and a dataset by owner/name and type; the note shows task, downloads and likes; lists show the type", async ({ page, magpie }) => {
  const notes = join(magpie.journal, "notes");
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("https://huggingface.co/openai-community/gpt2");
  await page.getByRole("button", { name: "Preview" }).click();
  const preview = page.getByRole("region", { name: "Preview" });
  await expect(preview.getByText("pkg:huggingface/openai-community/gpt2", { exact: true })).toBeVisible();
  await expect(preview.getByRole("list", { name: "Details" }).getByText("MIT", { exact: true })).toBeVisible();
  await expect(preview.getByText("Pretrained model on English language using a causal language modeling (CLM) objective.")).toBeVisible();
  expect(existsSync(join(notes, "huggingface--openai-community--gpt2.md"))).toBe(false); // nothing written before Save
  await page.getByLabel("Verdict").fill("fine for text generation tests");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("status").getByText("Saved to your personal journal: pkg:huggingface/openai-community/gpt2.")).toBeVisible();
  expect(existsSync(join(notes, "huggingface--openai-community--gpt2.md"))).toBe(true);

  await page.getByRole("button", { name: "Open the note" }).click();
  const hub = page.getByRole("list", { name: "On Hugging Face" });
  await expect(hub.getByText("text-generation", { exact: true })).toBeVisible();
  await expect(hub.getByText("30.6M downloads")).toHaveAttribute("title", "30,598,102 downloads in the last 30 days, at the last refresh");
  await expect(hub.getByText("3.8K likes")).toBeVisible();
  await expect(hub.getByText("updated 2024-02-19")).toBeVisible();

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("stanfordnlp/imdb");
  await page.getByLabel("Type of a bare name").selectOption("huggingface-dataset");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("status").getByText("Saved to your personal journal: pkg:huggingface/stanfordnlp/imdb?type=dataset.")).toBeVisible();
  expect(existsSync(join(notes, "huggingface-dataset--stanfordnlp--imdb.md"))).toBe(true);

  await page.getByRole("button", { name: /All notes/ }).click();
  await expect(page.getByRole("option", { name: /openai-community\/gpt2/ }).getByText("huggingface", { exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: /stanfordnlp\/imdb/ }).getByText("huggingface-dataset", { exact: true })).toBeVisible();
});

test("a Space's URL is refused, with the reason", async ({ page, magpie }) => {
  await magpie.open(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Package, PURL or GitHub URL").fill("https://huggingface.co/spaces/gradio/hello");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("Hugging Face Spaces are apps, not models or datasets you build on; RepoMagpie doesn't note them.")).toBeVisible();
});
