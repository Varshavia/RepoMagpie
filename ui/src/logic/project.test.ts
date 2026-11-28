import { test } from "node:test";
import assert from "node:assert/strict";
import { blockModeHelp, blockModeSaved, hostLabel, pullFirstLine, turnOnLabel } from "./project.ts";

// The Project view's button and identity line (docs/ui.md §7).

test("turnOnLabel: owner/repo with a remote; this repository without one, or before git answers", () => {
  assert.equal(turnOnLabel({ name: "acme/widget", host: "github.com", url: "https://github.com/acme/widget" }), "Turn on shared notes for acme/widget");
  assert.equal(turnOnLabel({ name: "app", host: null, url: null }), "Turn on shared notes for this repository");
  assert.equal(turnOnLabel(null), "Turn on shared notes for this repository");
});

// Two machines that both turn shared notes on collide on the second pull (docs/teams.md).
test("pullFirstLine: only when the branch tracks a remote branch; never before git answers", () => {
  const repository = { name: "acme/widget", host: "github.com", url: "https://github.com/acme/widget" };
  assert.equal(pullFirstLine({ repository, sharing: null, upstream: true }), "If a teammate may have turned them on already, pull first.");
  assert.equal(pullFirstLine({ repository, sharing: null, upstream: false }), null, "a remote without an upstream branch");
  assert.equal(pullFirstLine({ repository: null, sharing: null, upstream: false }), null);
  assert.equal(pullFirstLine(null), null);
});

// The block mode switch (decision 0069).
test("blockModeHelp: what on and off do; a settings file that can't be read says why it is off", () => {
  assert.match(blockModeHelp(true, null), /^On: when an agent installs a package this journal says to avoid, RepoMagpie stops it instead of asking\./);
  assert.match(blockModeHelp(false, null), /^Off: RepoMagpie asks before/);
  assert.equal(blockModeHelp(false, "settings.json isn't valid JSON"), "Off: .magpie/settings.json can't be read. Fix it, or delete it and turn block mode on here.");
  assert.equal(blockModeSaved(true), "Block mode is on. Commit .magpie/settings.json so it applies to your team.");
  assert.equal(blockModeSaved(false), "Block mode is off. Commit .magpie/settings.json so it applies to your team.");
});

test("hostLabel: the host, or no remote", () => {
  assert.equal(hostLabel({ name: "acme/widget", host: "gitlab.com", url: null }), "gitlab.com");
  assert.equal(hostLabel({ name: "app", host: null, url: null }), "no remote");
});
