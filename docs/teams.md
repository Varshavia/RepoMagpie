# Working as a team

A team keeps its dependency rules in the repository, next to the code. This page says how to start, how to review a rule, and what happens when a rule and someone's own note disagree.

## What the project journal is

The project journal is a `.magpie/` folder at the root of a git repository. It holds one Markdown note per package, like your personal journal, and it is committed with the code.

- A teammate gets it with `git pull`. From then on, their agent's `recall`, the install hook, `search` and `suggest` read it, next to their own journal.
- Only notes, `.magpie/.gitignore`, `tags.md` and, once block mode has been switched, `settings.json` are committed. The caches and the trash stay out (the `.gitignore` lists them).
- Anyone who can read the repository can read its notes. Don't put secrets in them.

Outside a git repository there is no project journal ([decision 0051](decisions/0051-no-project-journal-outside-git.md)).

## Starting one

Any of these creates `.magpie/` with its `.gitignore` and `tags.md`:

- **The app:** run `repomagpie ui` in the repository and choose **Project**. It names the repository, for example `acme/widget` on github.com. Click **Turn on shared notes for acme/widget**. Under the name, a line says whether the shared notes are committed and pushed yet. It reads only your local git, so it doesn't know about your teammates' new notes until you pull. Working in several repositories? **Switch project**, next to the name, opens another one in the same app; your agents keep using the folder they run in.
- **Your agent:** ask it to note something for the team, in your words: "We don't use moment here; note it for the team: date-fns instead, moment is unmaintained and big." It writes to the project journal and tells you `.magpie/` was created.
- **The command line:** `repomagpie note moment "avoid: unmaintained and big; use date-fns" --to project`.

To share one of your own notes, use **Copy to this project** on it in the app, or `repomagpie adopt <name>`. Then commit:

```sh
git add .magpie
git commit -m "Add our note on moment"
```

## Turned on shared notes on two machines?

One person turns shared notes on and pushes `.magpie/`; everyone else pulls first. In the app, **Turn on shared notes** says "If a teammate may have turned them on already, pull first." when your branch tracks a remote branch.

If two people turned them on, the second `git pull` stops with "untracked working tree files would be overwritten by merge", naming `.magpie/.gitignore`, `.magpie/tags.md` and any note. Your notes are still there. To keep them:

1. Move your `.magpie/` folder out of the repository, for example to `../magpie-mine`.
2. `git pull`. Now `.magpie/` holds your teammate's notes.
3. Copy your notes back in. For a note that came from your personal journal, use **Copy to this project** in the app or `repomagpie adopt <name>`. Otherwise, copy the files from `../magpie-mine/notes/` into `.magpie/notes/` by hand. A note on a package the project already has stays out: open both and merge the text yourself. Add any lines you wrote in your `tags.md` to the pulled one.
4. Commit and push `.magpie/`, then delete `../magpie-mine`.

## Reviewing rules with pull requests

A change to `.magpie/` is a change to the code, so it goes through a pull request like any other.

- **A note without a Verdict is a proposal.** It sits in the project inbox: anyone can add one, for example when a new dependency comes up.
- **A lead writes the Verdict and approves the pull request.** The Verdict is the decision: "avoid: unmaintained and big; use date-fns".

To make leads the only approvers of rule changes, add a line to `.github/CODEOWNERS` and turn on "Require review from Code Owners" for the main branch:

```
/.magpie/ @your-org/leads
```

## When a rule and a personal note disagree

The project note wins: it is the team's decision for this repository. Personal notes stay as context.

- `recall` and the install hook list the project note first, then the personal one.
- The agent follows the project note and mentions the personal one. When the project note says to avoid a package, the hook asks before the install, whatever the personal note says. With [block mode](#block-mode) on, it stops the install instead.
- Changing a project note changes it for everyone on the repository, so the agent does it only when you ask.

## A CI check for avoided packages

`repomagpie check` fails when a pull request's manifests add a package the project journal says to avoid. It needs no agent and nobody's RepoMagpie setup, so it also catches a package a teammate added by hand ([decision 0069](decisions/0069-the-teams-avoid-rule-enforced.md)).

```sh
repomagpie check --base origin/main
```

```
moment in package.json: the project journal says to avoid it. Verdict: "avoid: unmaintained and big; use date-fns"
1 package the project journal says to avoid, of 3 added since origin/main.
```

- **What it reads:** the manifests `repomagpie init` reads (`package.json`, `pyproject.toml`, `Cargo.toml`, in the closest folder that has any) and the project journal. It never reads your personal journal, even with `--home`: a personal note isn't a team rule.
- **`--base <ref>`:** only the packages that are new since that commit count; each manifest is read there with `git show`, without a checkout. Without `--base`, every dependency counts, which is useful once, on an existing repository.
- **What counts as avoid:** what makes the hook ask: the note's Verdict starts with "avoid", or its Avoid when section has text.
- **Exit codes:** 0 when nothing avoided was added, 1 when something was, 2 for a usage or read error (no project journal, a ref git doesn't know, a manifest that can't be read). `--json` prints the findings as one document.
- No network, no agent, no writes.

### The GitHub Actions workflow

Save it as `.github/workflows/repomagpie.yml`:

```yaml
name: RepoMagpie
on:
  pull_request:
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0 # the base branch's commits, for --base
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - run: npx -y repomagpie@0.6 check --base origin/${{ github.base_ref }}
```

- Under GitHub Actions, each finding is also an error annotation on the manifest, so it shows on the pull request's changed files.
- **Why `@0.6`, not `@latest`:** the check that runs on a pull request shouldn't change because a release came out that day. `0.6` takes the fix releases of 0.6 and waits for you to move the line to a new minor version. A workflow that names `@0.5` keeps working: `check` gives the same answers in 0.5 and 0.6. Before 1.0, a minor version may change the check's output.
- `fetch-depth: 0` fetches the history `--base` needs; with the default depth of 1, `origin/main` isn't there and the check exits 2.
- To pin the actions by commit, as some organisations require, replace each `@v7` with its commit SHA.

## Block mode

By default, when an agent is about to install a package the project journal says to avoid, the hook asks you first. With block mode on, it stops the install instead, in every agent RepoMagpie has a hook for, every time ([decision 0069](decisions/0069-the-teams-avoid-rule-enforced.md), [agents](agents.md#hooks-what-an-adapter-could-do)).

- **Turn it on:** in the app's Project view, set **Block mode** to **On**, under the sharing line. Or run `repomagpie init --block-mode on`. Both write `.magpie/settings.json`:

  ```json
  {
    "block_mode": true
  }
  ```

  Commit it, so the whole team gets it with their next `git pull`. `--block-mode off`, or **Off**, turns it off.
- **What stops:** only the project journal's avoid notes. Your personal avoid notes still ask. A personal note that says to use the package doesn't lift the team's block.
- **What the agent is told:** the package, the team's Verdict, and that it must not install it again in any form. The agent tells you, and you decide.
- **Going ahead on purpose:** run the install yourself in a terminal, or change the note in a pull request. Nothing lets an agent past it.
- **Unattended runs** with `--inform-only` aren't blocked: that flag never asks or denies. The CI check catches what they add. On a machine whose hook runs with it, `repomagpie doctor` says so on the project line: `block mode on; this machine's hook only informs, so it won't stop`.
- **A missing or broken `settings.json`** means block mode is off. `repomagpie doctor` says whether block mode is on, and says when the file can't be read.

## What's coming

After launch, team features build on git, not on a server: a sync button in the app, a draft note for each new dependency, a chat notice when `.magpie/` changes, and an organisation journal. The list and its order are in the [roadmap](roadmap.md#teams-after-launch).
