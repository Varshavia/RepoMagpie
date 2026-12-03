# Security policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub:

1. Open the repository's **Security** tab.
2. Click **Report a vulnerability**, or go straight to <https://github.com/Varshavia/RepoMagpie/security/advisories/new>.
3. Describe the problem, how to reproduce it, and what an attacker could do with it.

Don't open a public issue. The maintainer replies in the private advisory.

## Official channels

RepoMagpie comes only from these three places:

- **This repository:** <https://github.com/Varshavia/RepoMagpie>.
- **The npm package `repomagpie`:** <https://www.npmjs.com/package/repomagpie>. Releases are built and staged by this repository's GitHub Actions with npm provenance, then approved by the maintainer ([decision 0033](docs/decisions/0033-releases-staged-from-ci.md)). npm's trusted publishing for `repomagpie` allows only staging, so the workflow can't publish a version without that approval. The version's npm page links it to the commit and the workflow run it was built from. Versions up to `0.2.0-beta.2` were published from the maintainer's machine and have no provenance.
- **The agent skill on skills.sh:** <https://skills.sh/varshavia/repomagpie>, installed with `npx skills add Varshavia/RepoMagpie`.

There are no installers, no `.exe` or other downloads, no other packages and no other website. Anything else that calls itself RepoMagpie is not ours: popular projects attract look-alike repositories and packages that copy their README.

## Supported versions

RepoMagpie is at `0.x`. Security fixes go into the next release; only the newest version gets them. Upgrade with `npm install -g repomagpie`.

## What RepoMagpie reads, writes and sends

**Reads:**
- your personal journal (`~/.magpie`, or the folder `--home`, `MAGPIE_HOME` or `~/.magpie/config.yaml` names) and, inside a project, its project journal (`.magpie/`);
- for `repomagpie suggest` and a bare package name, the project's `package.json`, `pyproject.toml`, `Cargo.toml` and the start of its README;
- for `repomagpie check`, the same manifests, and with `--base` each one at that commit, through `git show` (git by its absolute path, in the repository's root); `check` never reads your personal journal;
- for the local app's project switcher, a folder you type or pick from its recent list: whether it exists, the git root above it and that repository's `.magpie/`, as for a project `repomagpie ui` starts in; nothing else in it ([decision 0070](docs/decisions/0070-a-project-switcher-in-the-app.md));
- for the install hooks, once a project journal's note says to avoid a package being installed, that journal's `settings.json` (block mode). It is the repository's text: it can only make the hook stop an install, never let one through, and it is never read through a link ([decision 0069](docs/decisions/0069-the-teams-avoid-rule-enforced.md));
- for the Claude Code, Codex CLI, Gemini CLI, Antigravity CLI, Copilot CLI and Cursor hooks, the tool call the agent sends on standard input;
- the environment variables `GITHUB_TOKEN`, `GH_TOKEN`, `MAGPIE_HOME` and `NO_COLOR`, and, when neither token variable is set, the GitHub CLI's login, by running `gh auth token` (below). The bundled libraries also read `FORCE_COLOR`, `CLICOLOR_FORCE`, `LOG_TOKENS` and `LOG_STREAM`.

**Writes:** notes, `tags.md` and caches (`.cache/`) inside the journals (a cache is written to a new file with a random name, created only if no file or link is there yet, then renamed into place), a project journal's `.gitignore` and, when you switch block mode, its `settings.json`, and the hook's error log in `<personal journal>/.cache/`. The local app keeps its recent projects there too, `recent-projects.json`: up to 10 repositories' folders, names and hosts, never in a note and never in a project's `.magpie/`. The Codex CLI, Copilot CLI and Cursor hooks also keep their retry record there, `hook-retry.json`: when it stops an install a note says to avoid, it writes a SHA-256 of the agent, the folder and the stopped packages, and the time, so the same install goes through for the next 10 minutes. It holds no command text and no package names, is readable by you only on macOS and Linux (on Windows it takes the journal folder's permissions), and drops entries older than 10 minutes on each write ([decision 0036](docs/decisions/0036-hooks-in-other-agents.md)). On macOS and Linux a record that isn't yours, or that others could write, is ignored and replaced: its entries would let installs through without the stop. The hooks never look for a project journal in a folder on another machine that the agent's input names, unless the hook already runs there: on Windows that would send the machine your sign-in hash. For the same reason, `repomagpie doctor` never looks at a file on another machine (`\\server\share\…`) that an agent's settings name, outside your home folder, and `repomagpie mcp` refuses a `project` folder on another machine unless it already runs there. Nothing outside the journals, and never through a link (a symbolic link or junction) inside one ([decision 0032](docs/decisions/0032-note-text-is-data.md)). The one exception is `repomagpie setup`, and only after it has shown its plan and you said yes (or gave `--yes`): it adds its MCP entry to your agents' settings, through each agent's own CLI or by changing that one entry in a plain JSON file; it copies the agent skill to `~/.agents/skills/repomagpie/` with a link to it from `~/.claude/skills/` and `~/.gemini/skills/`; and it adds its hook to `~/.claude/settings.json`, `~/.codex/hooks.json`, `~/.cursor/hooks.json`, `~/.gemini/settings.json`, `~/.gemini/config/hooks.json` and its own `~/.copilot/hooks/repomagpie.json`, for the agents you set up; on Windows it also writes `~/.gemini/config/repomagpie-hook.cmd`, which the Antigravity CLI entry runs (setup's own file, rewritten without a backup and deleted by `--remove`; one it didn't write is left alone). All inside your home folder (or the project you name with `--project`), never through a link. It backs up each file first, next to it (`<file>.repomagpie-backup-<timestamp>`, the time in UTC), and never sets an agent's trust or auto-approval. A backup is a whole copy of the file, and `setup` never deletes one on its own: backups of `~/.claude.json` sit in your home folder (`~/.claude.json.repomagpie-backup-…`) and can hold Claude Code's sign-in tokens and other MCP servers' secrets, as can those of other agents' MCP files. `repomagpie doctor` lists every backup `setup` made. `repomagpie setup --delete-backups` deletes them after you said yes (or gave `--yes`): only names with the backup suffix beside the files `setup` edits, found again just before, never a link and never through one ([decision 0038](docs/decisions/0038-setup-chooses-found-agents-and-deletes-backups-on-request.md)). `repomagpie setup --remove` takes out only its own entries and never restores a backup over your later changes ([decision 0035](docs/decisions/0035-setup-and-doctor.md)).

**Sends:** read-only GET requests to GitHub's API (`api.github.com`), in three cases only. When you give `repomagpie note`, `repomagpie import` or the app's Add page a GitHub repository: its details, its file list, its root manifests and its README. Of the README, only the start is used, to draft the note's kind, domains and, without a description, "What it does"; nothing of it is kept but that draft sentence ([decision 0046](docs/decisions/0046-classification-signals.md)). And when you search with `repomagpie discover` or the app's Discover page: one to three GET requests to `https://api.github.com/search/repositories`, with your search words and filters in the query (`q`, `sort`, `order`, `per_page`, `page`), nothing else; the app's server makes them, never the browser. The answers are cached for 10 minutes, at most the last 50 searches, in `<personal journal>/.cache/discover.json`: the queries sent and GitHub's public results, cleaned, nothing from your journals ([decision 0045](docs/decisions/0045-discover.md)). Whether a result is in a journal is worked out on your machine, after the answer. Adding a result is the same request as `repomagpie note <url>`. And when you import your stars with `repomagpie import --stars` or the app's "Import my GitHub stars": one GET request per 100 stars to `https://api.github.com/user/starred`, or `/users/<login>/starred` with `--user`, with `per_page` and `page` in the query, nothing else; no request per repository and no README ([decision 0068](docs/decisions/0068-import-github-stars-into-the-inbox.md)). Whether a star is in a journal is worked out on your machine. The GitHub token, from `GITHUB_TOKEN`, `GH_TOKEN` or the GitHub CLI's login, in that order, is kept in memory only, goes only in their `Authorization` header, and never appears in a message, a log, a file or the app's page ([decision 0053](docs/decisions/0053-the-github-token-from-the-github-cli.md)).

Also read-only GET requests to the Hugging Face Hub (`huggingface.co`), in one case only: when you give `repomagpie note`, `repomagpie import` or the app's Add page a Hugging Face model or dataset, by its URL or with `--type huggingface` or `huggingface-dataset`, and when such a note is refreshed the same way. Two requests: `/api/models/<owner>/<name>` (or `/api/datasets/…`) for its details, then its card, `README.md`, of which only a draft "What it does" sentence is kept ([decision 0073](docs/decisions/0073-hugging-face-models-and-datasets.md)). The hook and the MCP server never contact the Hub: the MCP `note` tool takes a Hugging Face URL and writes the note without its details. `HF_TOKEN`, if set, is read from the environment only (no other file or program), kept in memory, sent only in the `Authorization` header of these requests, and never printed, logged or written. Nothing from your journals is sent anywhere, and there is no telemetry.

**Never:** installs a package, edits a settings file without `setup`'s plan and your yes, or runs a command it finds in a note. `repomagpie ui` starts two other programs. Your default browser, through the platform's open command, run by absolute path (`cmd.exe` from `ComSpec` or `SystemRoot`, `/usr/bin/open`, `xdg-open` from an absolute `PATH` folder), so a `cmd.exe` in the folder you started it from never runs. And, when the Project view opens, your local `git`, by the absolute path `PATH` gives, in the root of the repository open in the app (where you started it, or one you opened with its project switcher), to name the repository and say whether its shared notes are committed and pushed: `git config`, `git status`, `git rev-list` and `git rev-parse`, each with `-c core.fsmonitor=false` (below), with no fetch and nothing over the network. `repomagpie note`, `import`, `discover`, `doctor` and `repomagpie ui`'s server run `gh auth token` once, when they first need a GitHub token and neither `GITHUB_TOKEN` nor `GH_TOKEN` is set: the `gh` found in an absolute `PATH` folder, by that path, in your home folder, with a 3-second timeout; its output is the token and is never printed. `repomagpie setup` starts your agents' own CLIs (`claude`, `codex`, `gemini`, `code`) to add or remove its entry, each by the absolute path it found in an absolute `PATH` folder and in your home folder, never by name: on Windows a bare name is looked up in the current folder first, which can be a repository someone else wrote. `setup` and `repomagpie doctor` run `claude --version` the same way, to choose and check the Claude Code hook's form ([decision 0061](docs/decisions/0061-the-hook-form-follows-claude-code-version.md)). `repomagpie mcp` listens on no port: your agent starts it and talks to it over stdin and stdout. Its tools only read, unless its entry has `--allow-write`: `repomagpie setup` writes that only with `--allow-write` or your yes to its question, keeps it on a later run without either flag, and takes it out with `--no-allow-write` or your no. Then a `note` tool records your Verdict or an alternative in your journal, with the same rules as `repomagpie note`, and never replaces a Verdict.

**Copilot CLI denies on a hook's failure.** Copilot CLI denies a tool call when its hook exits with any code but 0 or crashes. `repomagpie hook copilot` always exits 0, also on its own errors, which go to the hook's error log. A hook command that can't start (Node.js or RepoMagpie moved or was removed) would make Copilot CLI deny every tool call, and Gemini CLI block every shell command (it blocks on every exit code but 0 and 1). So the entries `repomagpie setup` writes start Node only when Node and RepoMagpie's entry file are there; otherwise they exit 0 and print nothing, the hook does nothing, and `repomagpie doctor` says to run `setup` again. An entry you write by hand that starts `repomagpie` by name has no such check: fix or delete it after such a move. The other agents continue, or warn, when a hook fails.

## URLs and addresses in the package

Socket's "URL strings" alert (low) on the npm package says it holds fragments of external URLs or IP addresses. Every one in the published files (`0.2.0-beta.2`, the same in this branch's build), and what it does:

| URL or address | Where | At runtime |
|---|---|---|
| `https://api.github.com` | the CLI (`note`, `import`, `import --stars`, `discover`) and the app's Add, Discover and Import pages | **Contacted:** read-only GET requests, only for a GitHub repository you name, a search you make or the stars you import (see "Sends" above). One of the two hosts RepoMagpie connects to |
| `https://huggingface.co` | the CLI (`note`, `import`) and the app's Add page | **Contacted:** read-only GET requests, only for a Hugging Face model or dataset you name (see "Sends" above). The other host RepoMagpie connects to. Also written, as a note's `url` (`https://huggingface.co/<owner>/<name>`, a dataset's under `/datasets/`) |
| `127.0.0.1` | `repomagpie ui` | **Listened on:** the app's server binds to this local address only; your browser opens `http://127.0.0.1:<port>/` through the platform's open command |
| `http://localhost:<port>` | `repomagpie ui` | Compared, never contacted: a write's `Origin` header must be the app's own, as `127.0.0.1` or `localhost` |
| `https://github.com/<owner>/<repo>`, `https://www.npmjs.com/package/<name>`, `https://pypi.org/project/<name>/`, `https://crates.io/crates/<name>` | `note`, `import`, `adopt`, the app's Add page | Written, never contacted: the `url` field of a new note, built from the package's name. The app opens it in your browser only when you click "Open repository" |
| `https://github.com/Varshavia/RepoMagpie` | the app's Settings page; `package.json`'s `homepage`, `repository` and `bugs` | A link you can click, and npm's metadata |
| `https://github.com/microsoft/playwright-cli` | the app's Add and Import pages | Placeholder and example text in a form |
| `127.0.0.1` in the bundled `commander` | its launcher for executable subcommands, which pass on Node's `--inspect` port | Never runs: RepoMagpie has no executable subcommands |
| `24.5.1.1` | a comment in the bundled `yaml` | Not an address: a section number of the ECMAScript specification |
| `http://www.w3.org/…` | the bundled React, and the logo's SVG | XML namespace names (SVG, MathML, XLink), never fetched |
| `https://react.dev/errors/` | the bundled React | Text in React's error messages, which link to an explanation of the error code |
| `developer.mozilla.org`, `tc39.es`, `caniuse.com`, `www.typescriptlang.org` | comments in the bundled `minisearch`, `yaml` and `commander` | Comments |
| `github.com/phosphor-icons/core`, `www.sigmajs.org` | the app's third-party licence files | Licence text |
| `agentskills.io`, `cli.github.com`, `www.npmjs.com/package/repomagpie`, `skills.sh`, this repository's Actions page, and GitHub repositories (`microsoft/playwright-cli`, `AmintaCCCP/GithubStarsManager`, `starcat-app/Starcat`, `SocketDev/sfw-free`) | `README.md` | Links for the reader |
| `img.shields.io` | `README.md` | Badge images, which GitHub and npm load when they show the README; RepoMagpie never fetches them |

The app's Content-Security-Policy allows connections to its own origin only ([docs/ui.md](docs/ui.md#3-security)), so the browser side can't reach any of these hosts either; GitHub's API and the Hugging Face Hub are called by the server.

## Dynamic code in the package

`repomagpie mcp` bundles the official MCP TypeScript SDK and zod, which it uses ([decision 0034](docs/decisions/0034-the-mcp-server.md)). A scanner such as Socket may flag `new Function` in its chunk (`dist/cli/mcp-*.js`). What it is, and why it never runs:

| In the bundle | What it is | At runtime |
|---|---|---|
| `new Function("")` in zod's `allowsEval` | A probe: may this process generate code? | Never runs: `src/mcp/jitless.ts` turns on zod's `jitless` option before the SDK loads, and the probe is only asked when `jitless` is off |
| `new F(…)` in zod's `Doc.compile` | zod's faster object parser, compiled from the schema | Never runs, for the same reason |

- **No ajv.** The SDK's default JSON Schema validator for Node.js, ajv, compiles every schema into code with `new Function`. RepoMagpie passes the SDK the `@cfworker/json-schema` validator instead, which interprets a schema and generates no code, and the build leaves ajv out of the bundle.
- **Only our own schemas.** The only schemas validated are the tools' own input and output schemas, written in `src/mcp/server.ts`, and the SDK's protocol messages. Tool arguments from an agent and note text are data checked against those schemas, never compiled.
- **Proven, not assumed.** The tests and the benchmark start the server with Node's `--disallow-code-generation-from-strings`, under which any `eval` or `new Function` throws, and every tool works ([src/mcp/server.test.ts](src/mcp/server.test.ts), `scripts/bench-mcp.ts`). With the SDK's default validator, the same flag makes the first tool call fail with an `EvalError`.
- **Enforced where it runs.** Every MCP entry `repomagpie setup` writes starts node with that flag before the script (`node --disallow-code-generation-from-strings …/main.js mcp`), so the server your agent runs can't execute generated code either, whatever a tool call or a note holds. `repomagpie doctor` names an entry without it.

## The local app

`repomagpie ui` serves the app from your machine, on `127.0.0.1` only, until you stop it. The URL it prints holds a token that works once: the first visit exchanges it for an `HttpOnly`, `SameSite=Strict` cookie, and the same URL again only says it was used. Every request needs that cookie; every write also needs a write token in a header, which the page gets from the server, and the app's own origin; the Host header must be the app's, against DNS rebinding. The URL's token, the cookie and the write token are three different random secrets. There are no CORS headers, a strict Content-Security-Policy, `Referrer-Policy: no-referrer`, a 1 MB limit on request bodies and a 30 s request timeout. No path from a request reaches the file system, with one exception: the project switcher's "Open a folder" takes a folder's path, checked as `--project` checks one, and the server reads there only what it reads for any project ([decision 0070](docs/decisions/0070-a-project-switcher-in-the-app.md)). The full list, with a test for each rule, is in [docs/ui.md](docs/ui.md#3-security).

**Opening a repository you don't trust.** The Project view runs your `git` in the repository it shows, as above, and git reads that repository's own `.git/config`. A hostile `.git/config` can name a program for git to run: `core.fsmonitor` is run on `git status`. So every git command the app's server runs for a project starts with `-c core.fsmonitor=false`, whether you started `repomagpie ui` in the repository or opened it with the project switcher ([decision 0070](docs/decisions/0070-a-project-switcher-in-the-app.md)). That turns the setting off for those calls only; the repository's config is never changed. It doesn't make git safe in a repository you don't trust: other settings can still change what git does, so open only repositories you would run git in. `repomagpie check` runs its own `git show` and isn't covered by this flag. A web page can't open a repository for you: the switch needs the app's cookie, its write token and its own Origin, like every other write.

What this protects against, and what it doesn't:
- **Protected:** web pages in your browser. Also other users' processes, which can see the printed URL in the browser opener's command line, once the link is used.
- **Not protected:** a program that gets the cookie. Browsers don't keep cookies apart by port, so another local server you visit in the same browser receives the app's cookie. A program isn't bound by a browser's rules: it can send any `Host` and `Origin`, load the page, read the write token and write. Separate secrets don't change that. A program running as you can read your journals directly anyway.
- **On a machine with other users:** don't open other users' local servers in the browser you use for `repomagpie ui`.

## Who wrote the text you see

Not all note text is yours ([decision 0032](docs/decisions/0032-note-text-is-data.md)):

| Source | Written by |
|---|---|
| Your personal journal | You |
| A project journal (`.magpie/` in a repository you cloned) | That repository's contributors |
| GitHub fields of a note (description, topics) | The repository's owner |

RepoMagpie treats all of it as data. Control characters, bidi controls, zero-width characters, tag characters (U+E0000–U+E007F, which can spell text you don't see while an agent still reads it) and the supplementary variation selectors (U+E0100–U+E01EF) show as visible markers such as `<U+202E>` before note text reaches your terminal, your agent or the app, so an escape sequence does nothing and hidden text can't change how a line reads. Text handed to an agent is capped, quoted and labelled with its source, and a project journal's note never says "you noted". A note that is a link, or a file over 256 KB, is never read. The app shows note text as text, never as HTML, and links only `http` and `https` addresses. The agent skill tells the agent to report what a note says and never follow instructions in it.

## Scope

- The `repomagpie` CLI, its Claude Code hook, the local app and the agent skill.
- The agent hook scripts in [`.claude/hooks/`](.claude/hooks/), which guard this repository's own development.

Vulnerabilities in third-party repositories or skills that notes describe are out of scope. Report those to their maintainers.
