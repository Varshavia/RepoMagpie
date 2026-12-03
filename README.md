<div align="center">

English · [Türkçe](docs/readme/README_tr.md) · [Deutsch](docs/readme/README_de.md) · [Español](docs/readme/README_es.md) · [简体中文](docs/readme/README_zh-CN.md) · [日本語](docs/readme/README_ja.md)

<img src="docs/assets/logo.svg" width="96" height="96" alt="RepoMagpie logo: a magpie in profile">

# RepoMagpie

### Your coding agent remembers the repos you've tried, and what you thought of them.

**RepoMagpie is your personal journal of the open-source repos and tools you've tried (libraries, CLIs, MCP servers, agent skills), with your own verdict on each. Your coding agent checks it before it picks a tool: it suggests what worked for you, and it stops on what you ruled out.**

[![npm version](https://img.shields.io/npm/v/repomagpie?style=flat-square&logo=npm&color=cb3837)](https://www.npmjs.com/package/repomagpie)
[![MCP server](https://img.shields.io/badge/MCP-server-5c4ee5?style=flat-square&logo=modelcontextprotocol&logoColor=white)](docs/spec.md#repomagpie-mcp)
[![Node.js 22.12 or later](https://img.shields.io/badge/Node.js-22.12%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#what-each-agent-gets)
[![CI status](https://img.shields.io/github/actions/workflow/status/Varshavia/RepoMagpie/ci.yml?branch=main&style=flat-square&label=CI&logo=githubactions&logoColor=white)](https://github.com/Varshavia/RepoMagpie/actions/workflows/ci.yml?query=branch%3Amain)
[![MIT licence](https://img.shields.io/badge/licence-MIT-f4c430?style=flat-square)](LICENSE)

[Install](#install) · [How it works](#how-it-works) · [What each agent gets](#what-each-agent-gets) · [Teams](#share-notes-with-your-team) · [FAQ](#faq) · [Documentation](#documentation)

</div>

Months ago you tried pdfkit and gave up on it. Today your agent is about to install it again. In Claude Code, RepoMagpie's hook puts your own note in the permission prompt:

```text
npm install pdfkit
…
RepoMagpie: you noted to avoid pdfkit (personal journal)
Verdict: "avoid: async streams painful; use puppeteer"
Alternatives in your personal journal: "puppeteer" (Verdict: "default for PDF rendering")
~/.magpie/notes/npm--pdfkit.md
…
Do you want to proceed?
```

The `…` lines are Claude Code's own, left out here. Your agent gets the same note, and is told to offer puppeteer instead.

It works in [seven coding agents](#what-each-agent-gets), among them Claude Code, Codex CLI, Cursor and Gemini CLI. Everything stays local: plain Markdown files on your machine, no account, no cloud server. For teams, the same notes can live in the repository and be shared through git ([below](#share-notes-with-your-team)).

**Status:** stable and in active development. The [changelog](CHANGELOG.md) lists every version; the [roadmap](docs/roadmap.md) shows what comes next.

## Install

**In Claude Code**, the plugin installs the skill, the MCP server and the hook in one step. First add the marketplace:

```text
/plugin marketplace add Varshavia/RepoMagpie
```

Then install the plugin:

```text
/plugin install repomagpie@repomagpie
```

**In any agent**, install the `repomagpie` command and set it up in your coding agents:

```bash
npm install -g repomagpie
repomagpie setup
```

`setup` shows which files it will change, asks first, and backs up each file it edits; `repomagpie setup --dry-run` only shows the plan ([agents](docs/agents.md)). Then `repomagpie doctor` shows what is wired in each agent. It also lists `setup`'s backups, which can hold your agents' secrets ([SECURITY.md](SECURITY.md#what-repomagpie-reads-writes-and-sends)); `repomagpie setup --delete-backups` deletes them.

Both need Node.js 22.12 or later. The plugin doesn't add the `repomagpie` command: for `repomagpie note`, `ui` and the rest, install the npm package too, and keep one of the two set up in Claude Code ([the plugin](#the-claude-code-plugin)).

> [!IMPORTANT]
> RepoMagpie comes only from [this repository](https://github.com/Varshavia/RepoMagpie) (also the Claude Code plugin's marketplace), the npm package [`repomagpie`](https://www.npmjs.com/package/repomagpie) and the agent skill on [skills.sh](https://skills.sh/varshavia/repomagpie). There are no installers, no `.exe` or other downloads, no other packages and no other website: anything else that calls itself RepoMagpie is not ours ([SECURITY.md](SECURITY.md#official-channels)).

## How it works

Three parts: you remember, your agent recalls, and you discover what to try next.

### Remember

Write your verdict, in your own words, on every repo and tool you try: when to use it, when to avoid it, and what to use instead. Each note is a Markdown file you own.

```bash
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --type npm --alternative puppeteer
repomagpie note https://github.com/microsoft/playwright-cli "use for agent browser tests" --use-when "an agent checks a web UI"
```

A GitHub URL also fetches the repository's licence, topics and agent skills, and `--use-when` lets you find the note later by what you need. GitHub allows 60 requests an hour without a token. To raise the limit, sign in with the GitHub CLI (`gh auth login`): RepoMagpie uses its login. Or set `GITHUB_TOKEN` or `GH_TOKEN`. A Hugging Face model or dataset works too: `repomagpie note https://huggingface.co/openai-community/gpt2` fetches its card, licence, task, downloads and likes, and the hook checks `hf download` like an install. A gated one needs `HF_TOKEN`. Your agent also offers, once at a task's end, to save a decision with your reason.

Already starred repos on GitHub? `repomagpie import --stars` shows what it would import before it writes anything:

```text
$ repomagpie import --stars
Reading your stars from GitHub…
Your GitHub stars: 8.
  8 new, 0 already in your journal.
  Top languages: Go 2, Rust 2, TypeScript 2, JavaScript 1, Markdown 1
  Top topics: cli 5, shell 2, tui 2, typescript 2, benchmark 1
Import all 8 of 8 new stars, starred 2026-08-30 to 2026-11-28:
  astral-sh/uv · Rust
  sharkdp/hyperfine · Rust
  drizzle-team/drizzle-orm · TypeScript
  …
  request/request · JavaScript · archived
Import these 8 into your personal journal's inbox? [y/N]
```

Each star lands in your inbox without a Verdict. Until you write one, it is a bookmark: recall and the hook never answer from it. In `repomagpie ui`, review the inbox: write the Verdict, set kind, domains, tags and rating, and press Ctrl+Enter.

![The inbox review in repomagpie ui: the Inbox tab, with four notes, and the Starred tab, with three, over the list; the Verdict being typed for Understand-Anything, with ai and tooling outlined as suggested domains, and tags to pick below](docs/assets/screen-inbox-review.png)

### Recall

![How RepoMagpie works: your agent is about to run npm install pdfkit; the skill or the MCP tool recall checks first, and the hook checks the install command as a backstop; both read your personal journal in ~/.magpie and the project journal in .magpie/; your Verdict, "avoid: async streams painful; use puppeteer", comes back, and your agent asks you before the install.](docs/assets/how-it-works.svg)

Before your agent picks a tool, the skill tells it to check your journals: `search` or `suggest` while it chooses, and `recall` before an install, as MCP tools or `repomagpie` commands. What worked for you is suggested; when a note says to avoid a package, your agent shows it to you and asks first. The hook checks the install command itself, in case the agent skips that step. The same commands work in your terminal:

```text
$ repomagpie recall pdfkit
pdfkit · npm · personal journal
  Verdict       avoid: async streams painful; use puppeteer
  Alternatives  puppeteer: default for PDF rendering
  ~/.magpie/notes/npm--pdfkit.md

$ repomagpie search "browser testing"
1  microsoft/playwright      github  personal  Verdict: default for end-to-end tests of web apps
2  microsoft/playwright-cli  github  personal  Verdict: use for agent browser tests
```

Ask your agent:

- **What do I have for browser testing?** Your agent searches your journals and answers with the notes it finds, Verdict first.
- **How should database security work in this project?** Your agent answers with your notes in the security and database domains that fit the project, and says why.
- **Install pdfkit.** Your agent recalls it first, shows your avoid note with its alternatives, and asks you before it installs anything.
- **Which of my tools fit this project?** `suggest` reads the project's manifests and README; your agent picks the notes that fit and names any dependency in use that you noted to avoid.

There is no extra model, no API key and no telemetry. RepoMagpie works as well as your agent follows the skill; without a hook, that includes the check before an install.

![Search in repomagpie ui: "browser testing" typed, and the notes that match listed with their Verdicts and the words they matched; microsoft/playwright is open beside the list, with its Verdict "default for end-to-end tests of web apps"](docs/assets/screen-search.png)

### Discover

Find new repos on GitHub by words, concern and kind, and add them to your journal with your take: `repomagpie discover`, or the app's Discover page. Each result says why it is there, and whether one of your journals already has a note on it.

### The local app

`repomagpie ui` opens your journals in the browser, on `127.0.0.1` only. Search lists your notes before you type, and Import takes a list you paste or your GitHub stars.

Check a package: what your journals say before an install, and what the hook does in each agent.

![Check a package in repomagpie ui: pdfkit's avoid note says the hook asks first or stops the first try, depending on the agent; left-pad has no note, so the hook stays silent](docs/assets/screen-check-package.png)

Suggest for this project: the notes that fit, and why each one is a candidate.

![Suggest in repomagpie ui: microsoft/playwright first, matched on the @playwright/test dependency; pdfkit listed last as in use with an avoid note, with pdf-lib and puppeteer instead](docs/assets/screen-suggest.png)

See a journal as a graph: notes, their tags, `[[links]]` and alternatives, coloured by domain if you choose. Click a note to read and edit it beside the graph.

![The graph page in repomagpie ui, coloured by domain: 42 notes, 13 tags and 75 connections; the most connected, such as #self-hosting, #ai-agents and #frontend, listed beside it](docs/assets/screen-graph.png)

## What each agent gets

What `repomagpie setup` sets up in each agent, on Linux, Windows or macOS with Node.js 22.12 or later ([agents](docs/agents.md)):

| Agent | MCP | Skill | Hook | When a note says to avoid a package |
|---|---|---|---|---|
| Claude Code | yes | yes | yes | the hook asks you |
| Codex CLI | yes | yes | yes | the hook stops the first try; your agent asks you |
| Cursor | yes | yes | yes | the hook stops the first try; your agent asks you |
| Gemini CLI | yes | yes | yes | the hook asks you |
| VS Code (GitHub Copilot) | yes | yes | no | no hook; the MCP server and the skill check it |
| Antigravity CLI | yes | yes | yes | the hook asks you |
| Copilot CLI | yes | yes | yes | the hook stops the first try; your agent asks you |

With a project's [block mode](#block-mode) on, every agent with a hook stops the install of a package the project journal says to avoid, every time. In Claude Code, [the plugin](#the-claude-code-plugin) gives you the same MCP server, skill and hook without `setup`; its note tool is off until you turn it on. Codex CLI runs a new hook only after you trust it in `/hooks`. Other agents with MCP or [Agent Skills](https://agentskills.io) can use the server or the skill: see [setting up by hand](docs/setup-by-hand.md). The package has no runtime dependencies, and paths with letters outside ASCII work.

## The Claude Code plugin

In Claude Code, the plugin installs the skill, the MCP server and the hook in one step, with no `repomagpie setup` ([install](#install)). From a terminal: `claude plugin marketplace add Varshavia/RepoMagpie`, then `claude plugin install repomagpie@repomagpie`. Claude Code fetches the `repomagpie` package from npm, at the version this repository's marketplace lists.

- **It needs Node.js 22.12 or later on `PATH`.** The plugin starts `node` by name, for the hook and for the MCP server. Run `node --version` where you start Claude Code.
- **The note tool is off by default.** The plugin reads your notes, but Claude can't save a Verdict until you turn on **Note tool** in `/config` (the plugin's row, "Note tool · repomagpie") and restart Claude Code. Then Claude saves only your words, never replaces a Verdict, and doesn't ask before each save ([decision 0065](docs/decisions/0065-the-plugin-note-tool-off-by-default.md)).
- **It reads the same journal as the command:** `~/.magpie`, or the folder `MAGPIE_HOME` names when Claude Code starts.
- **It doesn't add the `repomagpie` command.** For `repomagpie note`, `ui`, `discover`, `doctor` and your other agents, install the npm package too (`npm install -g repomagpie`). `repomagpie setup` then skips Claude Code while the plugin is on, and `repomagpie doctor` reports the plugin.
- **Set up with `setup` before?** Keep one of the two: `repomagpie setup --remove --agents claude-code` takes out setup's Claude Code entries. Until then `doctor` warns, and an avoided install still gets one prompt.
- **To update it:** `claude plugin marketplace update repomagpie`, then `claude plugin update repomagpie@repomagpie`. Claude Code doesn't update this marketplace on its own unless you turn on its auto-update (`/plugin`, Marketplaces).
- **To remove it:** `/plugin uninstall repomagpie@repomagpie`. Claude Code may keep the plugin's folder in its cache; `repomagpie doctor` calls it a cached copy.

## What RepoMagpie runs, sends and fetches

The same for the plugin and the npm install. [SECURITY.md](SECURITY.md#what-repomagpie-reads-writes-and-sends) has every detail.

- **Installing:** npm, or Claude Code for the plugin, fetches the `repomagpie` package from the npm registry. It has no install scripts and no runtime dependencies.
- **The hook** runs before each shell command your agent runs (in Claude Code, the `Bash`, `PowerShell` and `Monitor` tools). Node starts `repomagpie hook`, which reads the command; when the command installs packages, the hook reads your journals and answers with your note, or with nothing. It never runs the command, never approves it, and never uses the network. The Codex CLI, Cursor and Copilot CLI hooks keep a retry record in your journal's `.cache/`.
- **The MCP server** runs while your agent is open. The agent starts it and talks to it over stdin and stdout: no port, no network requests. Its tools read your journals; the `note` tool, only when you turn it on, writes your Verdict.
- **Commands you run:**
  - GitHub's API (`api.github.com`), with read-only GET requests: when you give `repomagpie note`, `import` or the app's Add page a GitHub repository, when you search with `repomagpie discover` or the app's Discover page, and when you import your stars (`repomagpie import --stars` or the app's Import page). They send that repository's name, your search or the login whose stars you read, and your GitHub token if there is one, never your notes.
  - The Hugging Face Hub (`huggingface.co`), with read-only GET requests: when you give `repomagpie note`, `import` or the app's Add page a Hugging Face model or dataset. They send its name, and `HF_TOKEN` if you set it, never your notes. The hook never contacts it.
  - `gh auth token`, once, when one of those, or `doctor`, needs a token and neither `GITHUB_TOKEN` nor `GH_TOKEN` is set.
  - `repomagpie setup` runs your agents' own commands (`claude`, `codex`, `gemini`, `code`) to add or remove its entries, after your yes. `setup` and `doctor` run `claude --version`.
  - `repomagpie ui` listens on `127.0.0.1` only and opens your browser. Its Project view runs your local `git` in the repository it shows, with no fetch.
- **Never:** telemetry, a model or an API key of its own, sending your notes, installing a package, or running a command found in a note.

## Share notes with your team

A project journal is a `.magpie/` folder in the repository, committed with the code. RepoMagpie's hook and `recall` read it for every contributor, next to each person's own journal. When a project note and a personal note disagree, the project note wins.

```sh
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --to project
git add .magpie && git commit -m "Add our note on pdfkit"
```

Or copy one of your own notes there: `repomagpie adopt pdfkit`. When a teammate's agent is about to run `npm install pdfkit`, the hook asks them first, and their `search` and `suggest` find the note too. Anyone who can read the repository can read its notes. [Working as a team](docs/teams.md) has the rest: reviewing rules in pull requests, and what happens on a conflict.

### A CI check

`repomagpie check` fails when the manifests add a package the project journal says to avoid. It needs no agent, so it also catches a package a teammate added by hand. In a pull request, `--base origin/main` checks only the packages the branch adds.

```text
$ repomagpie check
pdfkit in package.json: the project journal says to avoid it. Verdict: "avoid: async streams painful; use puppeteer"
1 package the project journal says to avoid, of 3 in the manifests.
```

It exits with 1 here. [Working as a team](docs/teams.md#the-github-actions-workflow) has a GitHub Actions workflow to paste.

### Block mode

By default the hook asks before an agent installs a package the project journal says to avoid. With block mode on, it stops the install instead:

```text
$ repomagpie init --block-mode on
Block mode is on for this project: the hook stops an agent's install of a package the project journal says to avoid, instead of asking.
Commit .magpie/settings.json so it applies to your team.
```

Only the project journal's avoid notes stop an install; your personal ones still ask. To go ahead on purpose, run the install yourself in a terminal, or change the note in a pull request. The app's Project view has the same switch.

### Switch project in the app

In `repomagpie ui`, the Project view names the repository and says whether its shared notes are committed and pushed. **Switch project** lists the repositories you used recently, and opens another folder. Agents and hooks don't follow the switch: they use the folder they run in.

![The Project view in repomagpie ui: acme/checkout on github.com, with the Switch project menu open: acme/checkout, the current one, and acme/storefront under Recent projects, and a field to open a folder; below it "Shared notes are committed." and the Block mode switch, then the project journal's three notes; zod is open, and says your personal journal has a note on it too](docs/assets/screen-project.png)

## How it compares

| Tool | What it knows | When you see it |
|---|---|---|
| Star managers, such as [Starcat](https://github.com/starcat-app/Starcat) and [GithubStarsManager](https://github.com/AmintaCCCP/GithubStarsManager) | The repositories you starred, with tags and notes | When you search them later |
| Supply-chain scanners, such as [Socket Firewall Free](https://github.com/SocketDev/sfw-free) | Malware, vulnerabilities and popularity, from global data | Before an install |
| RepoMagpie | Your verdicts and your team's | Before an install, when you search, and when you start a project |

A line like "avoid pdfkit" in `CLAUDE.md` covers one project. A RepoMagpie note works across projects, shows up in search, and the hook checks it on every install. It isn't session or conversation memory: it remembers your decisions about tools, which you write. A star list or an awesome list holds no opinion your agent can use; a note does. RepoMagpie isn't a scanner: it never claims to detect malware or vulnerabilities, so run one next to it ([vision](docs/vision.md#non-goals)).

## FAQ

<details>
<summary><strong>Does RepoMagpie send my notes anywhere?</strong></summary>

No. Your journals are Markdown files on your machine, and there is no telemetry. The only network requests are read-only calls to GitHub's API, when you add a note from a GitHub repository, search with `discover` or import your stars: they send that repository's name, your search or the login whose stars you read, and your GitHub token if there is one (`GITHUB_TOKEN`, `GH_TOKEN` or the GitHub CLI's login), never your notes. And to the Hugging Face Hub, when you add a note on a model or dataset: its name, and `HF_TOKEN` if you set it. `repomagpie ui` listens on `127.0.0.1` only. Your agent's model provider sees the notes your agent reads. See [SECURITY.md](SECURITY.md#what-repomagpie-reads-writes-and-sends).

</details>

<details>
<summary><strong>Does RepoMagpie use AI?</strong></summary>

Not a model of its own: its commands match names and words, and call no model. The AI is the coding agent you already use, which reads and saves your notes through the skill and the MCP tools. The skill tells it never to write your Verdict for you, never to delete a note you didn't name, and never to install a package you noted to avoid without asking you; a hook checks that last one too.

</details>

<details>
<summary><strong>Does the hook block installs?</strong></summary>

It never approves one. When a note says to avoid the package, the hook asks you, or stops the first try so that your agent asks you ([the table](#what-each-agent-gets)); after a stop, the same install goes through for 10 minutes. A project can turn on [block mode](#block-mode): then the hook stops every agent install of a package the project journal says to avoid, and you run the install yourself if you want it. Any other note, or an error in RepoMagpie, never stops an install. See the [hook contract](docs/spec.md#6-hook-contract).

</details>

<details>
<summary><strong>Will my agent treat my GitHub stars as advice?</strong></summary>

No. A star is a bookmark, not a decision. `repomagpie import --stars` shows what it would import before it writes anything, and puts each starred repository in your inbox without a Verdict. Until you write one, recall and the install hooks never answer from that note, and `catalog` leaves it out; `search` and `suggest` list it last, marked "starred on GitHub, not reviewed". The app keeps these notes in the Inbox's Starred tab. See [decision 0068](docs/decisions/0068-import-github-stars-into-the-inbox.md).

</details>

<details>
<summary><strong>How do I remove it?</strong></summary>

Run `repomagpie setup --remove`. It takes out only RepoMagpie's own MCP entries, hooks and skill folders, never restores a backup over your later changes, and leaves your journals and `setup`'s backups. With `--agents`, the shared skill folder stays while another agent still reads it. Then `repomagpie setup --delete-backups` deletes the backups after asking, and `npm uninstall -g repomagpie` removes the command. The Claude Code plugin: `/plugin uninstall repomagpie@repomagpie`.

</details>

<details>
<summary><strong>Can a team agree on rules with it?</strong></summary>

Yes. The project journal, `.magpie/` in the repository, is committed with the code, and every teammate's agent reads it after `git pull`. When it and a personal note disagree, the project note wins. Review rule changes in pull requests, and let leads approve them with a `CODEOWNERS` line. `repomagpie check` enforces the avoid notes in CI, and [block mode](#block-mode) makes the hook stop instead of ask. See [working as a team](docs/teams.md).

</details>

<details>
<summary><strong>Where are my notes, and can I edit them by hand?</strong></summary>

Each note is one Markdown file with YAML frontmatter, in `~/.magpie/notes/` or a project's `.magpie/notes/` ([note schema](docs/note-schema.md)). Edit them in any editor: RepoMagpie reads hand-written notes even with fields or sections missing, and never rewrites your sections. Set `MAGPIE_HOME` or pass `--home` to keep your journal elsewhere. `repomagpie delete` moves a note to the journal's `.trash/`.

</details>

## Documentation

- [Spec](docs/spec.md): every command, flag and `--json` document (`repomagpie --help` lists the commands)
- [Agents](docs/agents.md): what each coding agent supports, and [setting up by hand](docs/setup-by-hand.md)
- [Working as a team](docs/teams.md): the project journal, the CI check and block mode
- [Note schema](docs/note-schema.md): the format of a note
- [The local app](docs/ui.md): screens, API and security rules
- [Testing RepoMagpie for a week](TESTING.md): the steps for a week with RepoMagpie, and how to send feedback
- [Vision](docs/vision.md), [competitors](docs/competitors.md) and [decisions](docs/decisions/)

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the five-minute setup, the tests to run, and how to claim an issue: look for [`good first issue`](https://github.com/Varshavia/RepoMagpie/labels/good%20first%20issue). Everyone follows the [code of conduct](CODE_OF_CONDUCT.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) © 2026 Yusuf Suat Babacan
