# Decision records

Short records of significant decisions. One file per decision: `NNNN-short-title.md`.

Format: **Status** (proposed / accepted / superseded by NNNN), **Context**, **Decision**, **Consequences**.
**When a record can change:** before it is merged to `main`, a record may be revised on its branch. Once merged, it is immutable: only editorial edits are allowed, and any other change needs a new record that supersedes it.

**Editorial edit:** fixing typos, broken links, or terminology to match `docs/glossary.md`, without changing what was decided, why, or the consequences. Editorial edits are allowed on records merged to `main`; anything else requires a new superseding record. Every editorial edit appends a line at the bottom of the record: `Editorial (YYYY-MM-DD): <what changed>. Substance unchanged.`

| # | Decision | Status |
|---|---|---|
| 0001 | [Plain Markdown storage](0001-plain-markdown-storage.md) | accepted |
| 0002 | [CLI first, SKILL.md, MCP later](0002-cli-first.md) | accepted (command name amended by 0031; MCP's timing and audience superseded by 0034) |
| 0003 | [Personal vault lives outside the repo](0003-vault-outside-repo.md) | accepted |
| 0004 | [English everywhere](0004-english-everywhere.md) | accepted |
| 0005 | [Human-written "when it's useful"](0005-human-written-usefulness.md) | superseded by 0018 |
| 0006 | [One note per repository; skills are searchable lines](0006-skills-as-searchable-lines.md) | accepted |
| 0007 | [Typed relations in frontmatter](0007-typed-relations-in-frontmatter.md) | accepted in part by 0027 (`alternatives`); `works_with` stays proposed |
| 0008 | [Machine-readable output for every command](0008-machine-readable-output.md) | accepted |
| 0009 | [Positioning: what you learned, shown before install](0009-positioning-dependency-memory.md) | accepted (the one-liner superseded by 0060) |
| 0010 | [v0.1 scope](0010-v0-1-scope.md) | accepted (scope extended by 0021; recall's "never blocks" refined by 0024; the graph's status changed by 0026; "MCP server: later" superseded by 0034) |
| 0011 | [Vet and drift: record and integrate, no scanner](0011-vet-and-drift-reduced.md) | accepted |
| 0012 | [Branch workflow](0012-branch-workflow.md) | accepted (the merge method for outside pull requests superseded by 0062) |
| 0013 | [Two journal scopes, one format](0013-two-journal-scopes.md) | accepted |
| 0014 | [Close step 1.5 with desk research instead of interviews](0014-step-1-5-desk-research.md) | accepted |
| 0015 | [Language and runtime: TypeScript on Node.js](0015-typescript-on-node.md) | accepted (command name settled by 0031) |
| 0016 | [Journal locations and config resolution](0016-journal-locations-and-config.md) | accepted (the walk outside git superseded by 0051) |
| 0017 | [Package identity with Package URL (PURL)](0017-package-identity-purl.md) | accepted |
| 0018 | [AI drafts, humans decide](0018-ai-drafts-humans-decide.md) | accepted (supersedes 0005) |
| 0019 | [No star import in v0.1](0019-no-star-import-in-v0-1.md) | accepted |
| 0020 | [Unknown licence](0020-unknown-license.md) | accepted |
| 0021 | [Local UI server](0021-local-ui-server.md) | accepted |
| 0022 | [Frontend stack](0022-frontend-stack.md) | accepted |
| 0023 | [The API is the `--json` contract](0023-api-is-the-json-contract.md) | accepted |
| 0024 | [Recall asks on avoid notes](0024-recall-asks-on-avoid-notes.md) | accepted (refines 0010; refined by 0036 for agents that can't ask, and by 0069 for a project in block mode) |
| 0025 | [Bundle the CLI](0025-bundle-the-cli.md) | accepted |
| 0026 | [The app is the workspace; v0.2 is "Connect"](0026-the-app-is-the-workspace.md) | accepted (changes the graph's status in 0010) |
| 0027 | [`alternatives` becomes active; `works_with` stays planned](0027-alternatives-active.md) | accepted (accepts 0007 in part) |
| 0028 | [The graph page](0028-the-graph-page.md) | accepted (the "Tag nodes" row and labelling every node under 150 superseded by 0044; the first files' size line superseded by 0048) |
| 0029 | [Recall names alternatives](0029-recall-names-alternatives.md) | accepted (the avoid mark superseded by 0059) |
| 0030 | [GitHub topics become tags](0030-github-topics-become-tags.md) | accepted (kind of a registry package note added by 0039; kind rule 10 changed and rules 3a, 7a and 8a added by 0047) |
| 0031 | [The command is `repomagpie`](0031-the-command-is-repomagpie.md) | accepted (amends 0002's command name) |
| 0032 | [Note text is data](0032-note-text-is-data.md) | accepted |
| 0033 | [Releases are staged from CI](0033-releases-staged-from-ci.md) | accepted |
| 0034 | [The MCP server](0034-the-mcp-server.md) | accepted (supersedes the MCP timing in 0002 and 0010; the note tool's default refined by 0064 for the Claude Code plugin) |
| 0035 | [`setup` and `doctor` change other tools' settings safely](0035-setup-and-doctor.md) | accepted (hook entries for other agents refined by 0036; which agents are chosen, deleting backups and doctor's to-dos refined by 0038; removing the shared skill refined by 0052; the hook's form superseded by 0061; the absolute `node` refined by 0063 for the Claude Code plugin) |
| 0036 | [The hook in agents that can't ask](0036-hooks-in-other-agents.md) | accepted (refines 0024 and 0035; refined by 0069: block mode never hands out the retry) |
| 0037 | [Deleting a note moves it to the trash](0037-deleting-a-note-moves-it-to-the-trash.md) | accepted |
| 0038 | [`setup` chooses agents found by command or app, and deletes its backups on request](0038-setup-chooses-found-agents-and-deletes-backups-on-request.md) | accepted (refines 0035) |
| 0039 | [A note on a registry package starts as `library`](0039-a-registry-package-note-starts-as-library.md) | accepted (adds to 0030) |
| 0040 | [Domains: a second axis on a note](0040-domains-a-second-axis.md) | accepted (adds to 0030; vocabulary and mapping changed by 0055) |
| 0041 | [Structured search: domains, tags, aliases and `why`](0041-structured-search.md) | accepted (changes `search --tag`; adds a tool to 0034; its L superseded by 0071) |
| 0042 | [The Stop reminder: an opt-in nudge to offer a note](0042-the-stop-reminder.md) | accepted (adds to 0035) |
| 0043 | [The graph colours by domain on request, and fetches its data while its code loads](0043-the-graph-colours-by-domain.md) | accepted (adds to 0028; tokens changed by 0055) |
| 0044 | [Graph labels never overlap, and tags on one note are hidden by default](0044-graph-labels-never-overlap.md) | accepted (supersedes parts of 0028) |
| 0045 | [Discover: search GitHub from RepoMagpie](0045-discover.md) | accepted (adds to 0034, which it leaves offline; rules 2 and 6 refined by 0053; rules 3 and 7 by 0054; `DOMAIN_TOPICS` changed by 0055) |
| 0046 | [Classification signals beyond topics](0046-classification-signals.md) | accepted (adds to 0030 and 0040) |
| 0047 | [Kind rules, measured](0047-kind-rules-measured.md) | accepted (changes 0030's kind rules) |
| 0048 | [The first files' line, measured](0048-the-first-load-line-measured.md) | accepted (supersedes 0028's first-files line) |
| 0049 | [The graph opens faster](0049-the-graph-opens-faster.md) | accepted (supersedes parts of 0028's layout) |
| 0050 | [The agent's path](0050-the-agents-path.md) | accepted |
| 0051 | [No project journal outside a git repository](0051-no-project-journal-outside-git.md) | accepted (supersedes 0016's walk outside git) |
| 0052 | [`setup --remove` keeps the shared skill while another agent uses it](0052-remove-keeps-the-shared-skill-while-an-agent-uses-it.md) | accepted (refines 0035) |
| 0053 | [The GitHub token from the GitHub CLI's login](0053-the-github-token-from-the-github-cli.md) | accepted (refines 0045) |
| 0054 | [Discover: results that fit](0054-discover-results-that-fit.md) | accepted (refines 0045) |
| 0055 | [Four domains, and `styling` becomes `frontend`](0055-four-domains-and-frontend.md) | accepted (changes 0040, 0043 and 0045; `react`, `vue`, `ui` and `flutter` taken out of suggestions by 0056) |
| 0056 | [Domain labels for the sixteen domains, and the mappings measured](0056-domain-labels-for-sixteen-domains.md) | accepted (changes 0055's rules 1 and 2) |
| 0057 | [The cache is updated, not rewritten](0057-the-cache-is-updated-not-rewritten.md) | accepted (adds to 0050) |
| 0058 | [The type of a bare name](0058-the-type-of-a-bare-name.md) | accepted (adds to the spec's bare-name rule) |
| 0059 | [An avoided alternative is marked](0059-an-avoided-alternative-is-marked.md) | accepted (supersedes 0029's avoid mark) |
| 0060 | [Positioning: your journal of repos and tools, checked before your agent picks one](0060-positioning-your-journal-checked-before-your-agent-picks.md) | accepted (supersedes 0009's one-liner) |
| 0061 | [The Claude Code hook's form follows Claude Code's version](0061-the-hook-form-follows-claude-code-version.md) | accepted (supersedes 0035's hook form) |
| 0062 | [Outside pull requests are squash-merged](0062-outside-pull-requests-are-squash-merged.md) | accepted (supersedes 0012's merge method for outside pull requests) |
| 0063 | [The npm package is a Claude Code plugin](0063-a-claude-code-plugin.md) | accepted (refines 0035's absolute `node` for the plugin's entries; the read-only MCP server refined by 0064; the node-missing check moved after launch by 0066) |
| 0064 | [The plugin's note tool, behind a switch](0064-the-plugin-note-tool-behind-a-switch.md) | accepted (refines 0063's read-only MCP server and 0034's default for the plugin; its default superseded by 0065; `doctor` and the switch superseded by 0067) |
| 0065 | [The plugin's note tool is off by default](0065-the-plugin-note-tool-off-by-default.md) | accepted (supersedes 0064's default) |
| 0066 | [The plugin's node-missing check comes after launch](0066-the-node-missing-check-after-launch.md) | accepted (supersedes 0063's node-missing check before the marketplace) |
| 0067 | [`doctor` reports what the plugin provides](0067-doctor-reports-what-the-plugin-provides.md) | accepted (supersedes 0064's consequence that `doctor` doesn't report the switch) |
| 0068 | [Import GitHub stars into the inbox](0068-import-github-stars-into-the-inbox.md) | accepted (builds the `import --stars` 0019 left for later; selection refined by 0072) |
| 0069 | [The team's avoid rule, enforced: `repomagpie check` and block mode](0069-the-teams-avoid-rule-enforced.md) | accepted (refines 0024's "never denies" and 0036's retry for a project in block mode; adds `.magpie/settings.json`) |
| 0070 | [A project switcher in the app](0070-a-project-switcher-in-the-app.md) | accepted (one exception to the app's "no path from a request reaches the file system": opening a project; 0021's notes-by-PURL unchanged) |
| 0071 | [Search counts the words a note matched](0071-search-counts-the-words-a-note-matched.md) | accepted (supersedes 0041's definition of L) |
| 0072 | [Stars on your own repositories are left out](0072-stars-on-your-own-repositories-are-left-out.md) | accepted (refines 0068's selection; adds `--include-own`) |
| 0073 | [Hugging Face models and datasets](0073-hugging-face-models-and-datasets.md) | accepted (adds a subject type to 0017; 0058's order unchanged; the MCP server takes a Hugging Face URL without the network, as 0034 allows) |
