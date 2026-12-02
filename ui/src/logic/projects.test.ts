import { test } from "node:test";
import assert from "node:assert/strict";
import { projectDrafts, projectName, projectState, unsavedLine } from "./projects.ts";

// The project switcher's rows and its line about unsaved changes (decision 0070, docs/ui.md §7).

const row = (over: Partial<{ path: string; name: string | null; host: string | null; found: boolean; current: boolean }> = {}) =>
  ({ path: "/work/widget", name: null, host: null, found: true, current: false, ...over });

test("projectName: the repository's name once git gave it; the folder's name before, on any system", () => {
  assert.equal(projectName(row({ name: "acme/widget" })), "acme/widget");
  assert.equal(projectName(row()), "widget");
  assert.equal(projectName(row({ path: "C:\\code\\app\\" })), "app");
  assert.equal(projectName(row({ path: "/" })), "/");
});

test("projectState: not found first, then Current, then the host or no remote; nothing before git answered", () => {
  assert.equal(projectState(row({ found: false, current: true, name: "acme/widget", host: "github.com" })), "not found");
  assert.equal(projectState(row({ current: true, name: "acme/widget", host: "github.com" })), "Current");
  assert.equal(projectState(row({ name: "acme/widget", host: "github.com" })), "github.com");
  assert.equal(projectState(row({ name: "widget", host: null })), "no remote");
  assert.equal(projectState(row()), "");
});

test("projectDrafts and unsavedLine: only the project's notes count; nothing to say without one", () => {
  assert.equal(projectDrafts(["personal id pkg:npm/a", "project id pkg:npm/b", "project file npm--c.md", "projectx"]), 2);
  assert.equal(unsavedLine(0), null);
  assert.equal(unsavedLine(1), "Switching discards your unsaved changes to 1 shared note.");
  assert.equal(unsavedLine(3), "Switching discards your unsaved changes to 3 shared notes.");
});
