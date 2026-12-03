<div align="center">

[English](../../README.md) · [Türkçe](README_tr.md) · [Deutsch](README_de.md) · [Español](README_es.md) · 简体中文 · [日本語](README_ja.md)

_本文是英文 README 的翻译，可能落后于英文版；以英文 README 为准。译自 2026-12-02 的英文 README。_

<img src="../assets/logo.svg" width="96" height="96" alt="RepoMagpie 标志：一只侧身的喜鹊">

# RepoMagpie

### 你的编程智能体会记住你试过的仓库，以及你对它们的看法。

**RepoMagpie 是你的个人笔记库，记录你试过的开源仓库和工具（库、CLI、MCP 服务器、智能体 skill），每一个都附有你自己的结论。你的编程智能体在选用工具之前会先查看它：推荐对你有用的，遇到你已排除的就停下来。**

[![npm 版本](https://img.shields.io/npm/v/repomagpie?style=flat-square&logo=npm&color=cb3837)](https://www.npmjs.com/package/repomagpie)
[![MCP 服务器](https://img.shields.io/badge/MCP-server-5c4ee5?style=flat-square&logo=modelcontextprotocol&logoColor=white)](../spec.md#repomagpie-mcp)
[![Node.js 22.12 或更高版本](https://img.shields.io/badge/Node.js-22.12%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#每个智能体得到什么)
[![CI 状态](https://img.shields.io/github/actions/workflow/status/Varshavia/RepoMagpie/ci.yml?branch=main&style=flat-square&label=CI&logo=githubactions&logoColor=white)](https://github.com/Varshavia/RepoMagpie/actions/workflows/ci.yml?query=branch%3Amain)
[![MIT 许可证](https://img.shields.io/badge/licence-MIT-f4c430?style=flat-square)](../../LICENSE)

[安装](#安装) · [工作原理](#工作原理) · [每个智能体得到什么](#每个智能体得到什么) · [团队](#与团队共享笔记) · [常见问题](#常见问题) · [文档](#文档)

</div>

几个月前你试过 pdfkit，后来放弃了。今天你的智能体又要安装它。在 Claude Code 中，RepoMagpie 的 hook（钩子）会把你自己的笔记放进权限确认提示里：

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

`…` 行是 Claude Code 自己的内容，这里省略了。你的智能体也会收到同一条笔记，并被告知改为推荐 puppeteer。

它可用于[七个编程智能体](#每个智能体得到什么)，包括 Claude Code、Codex CLI、Cursor 和 Gemini CLI。一切都留在本地：你机器上的纯 Markdown 文件，无需账号，没有云端服务器。对于团队，同样的笔记可以放在仓库中，通过 git 共享（[见下文](#与团队共享笔记)）。

**状态：** 稳定版，仍在积极开发中。[更新日志](../../CHANGELOG.md)列出每个版本；[路线图](../roadmap.md)展示接下来的计划。

## 安装

**在 Claude Code 中**，插件一步就能安装 skill、MCP 服务器和 hook。先添加插件市场（marketplace）：

```text
/plugin marketplace add Varshavia/RepoMagpie
```

然后安装插件：

```text
/plugin install repomagpie@repomagpie
```

**在任何智能体中**，安装 `repomagpie` 命令，并在你的编程智能体中完成设置：

```bash
npm install -g repomagpie
repomagpie setup
```

`setup` 会显示它将修改哪些文件，先征求你的同意，并备份它编辑的每个文件；`repomagpie setup --dry-run` 只显示计划（[智能体](../agents.md)）。之后，`repomagpie doctor` 会显示每个智能体中已接入了什么。它还会列出 `setup` 的备份，这些备份可能包含你的智能体的机密信息（[SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends)）；`repomagpie setup --delete-backups` 会删除它们。

两种方式都需要 Node.js 22.12 或更高版本。插件不会添加 `repomagpie` 命令：要使用 `repomagpie note`、`ui` 等命令，也请安装 npm 包，并在 Claude Code 中只保留其中一种设置（[插件](#claude-code-插件)）。

> [!IMPORTANT]
> RepoMagpie 只来自[这个仓库](https://github.com/Varshavia/RepoMagpie)（它也是 Claude Code 插件的插件市场）、npm 包 [`repomagpie`](https://www.npmjs.com/package/repomagpie) 和 [skills.sh](https://skills.sh/varshavia/repomagpie) 上的智能体 skill。没有安装程序，没有 `.exe` 或其他下载，没有其他包，也没有其他网站：任何其他自称 RepoMagpie 的东西都不是我们的（[SECURITY.md](../../SECURITY.md#official-channels)）。

## 工作原理

三个部分：你来记录，智能体来查阅，你再去发现接下来要试的东西。

### 记录

用你自己的话，为你试过的每个仓库和工具写下结论：什么时候用，什么时候避免，以及用什么代替。每条笔记都是归你所有的 Markdown 文件。

```bash
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --type npm --alternative puppeteer
repomagpie note https://github.com/microsoft/playwright-cli "use for agent browser tests" --use-when "an agent checks a web UI"
```

GitHub URL 还会获取仓库的许可证、topics 和智能体 skill，`--use-when` 让你以后能按需求找到这条笔记。没有 token 时，GitHub 每小时允许 60 次请求。要提高限额，请用 GitHub CLI 登录（`gh auth login`）：RepoMagpie 会使用它的登录状态。也可以设置 `GITHUB_TOKEN` 或 `GH_TOKEN`。Hugging Face 的模型或数据集也可以：`repomagpie note https://huggingface.co/openai-community/gpt2` 会获取它的模型卡、许可证、任务、下载量和点赞数，hook 也会像检查安装一样检查 `hf download`。受限访问（gated）的需要 `HF_TOKEN`。你的智能体也会在一个任务结束时提出一次，把决定连同你的理由一起保存。

在 GitHub 上已经给仓库加过星标？`repomagpie import --stars` 在写入任何内容之前会先显示它要导入什么：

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

每个星标都会不带 Verdict 地进入你的 inbox。在你写下 Verdict 之前，它只是书签：recall 和 hook 从不根据它回答。在 `repomagpie ui` 中审阅 inbox：写下 Verdict，设置类型、领域、标签和评分，然后按 Ctrl+Enter。

![repomagpie ui 中的 inbox 审阅：列表上方是有四条笔记的 Inbox 标签页和有三条笔记的 Starred 标签页；正在为 Understand-Anything 输入 Verdict，ai 和 tooling 被框出作为建议的领域，下方是可选的标签](../assets/screen-inbox-review.png)

### 查阅

![RepoMagpie 的工作原理：你的智能体要运行 npm install pdfkit；skill 或 MCP 工具 recall 先检查，hook 作为兜底检查安装命令；两者都读取 ~/.magpie 中的个人笔记库和 .magpie/ 中的项目笔记库；你的 Verdict "avoid: async streams painful; use puppeteer" 被返回，你的智能体在安装前询问你。](../assets/how-it-works.svg)

在你的智能体选用工具之前，skill 会让它查看你的笔记库：挑选时用 `search` 或 `suggest`，安装前用 `recall`，可以作为 MCP 工具，也可以作为 `repomagpie` 命令。对你有用的会被推荐；当一条笔记说要避免这个包时，你的智能体会把它展示给你并先询问你。hook 会检查安装命令本身，以防智能体跳过这一步。同样的命令也能在你的终端中使用：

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

问问你的智能体：

- **我有什么可以用来做浏览器测试？** 你的智能体会搜索你的笔记库（journal），用找到的笔记回答，Verdict 在前。
- **这个项目中的数据库安全应该怎么做？** 你的智能体会用你在 security 和 database 领域中适合这个项目的笔记来回答，并说明原因。
- **安装 pdfkit。** 你的智能体会先查一下它，展示你那条要避免它的笔记及其替代方案，并在安装任何东西之前询问你。
- **我的哪些工具适合这个项目？** `suggest` 读取项目的清单文件和 README；你的智能体挑选合适的笔记，并指出项目中正在使用、而你记录过要避免的依赖。

没有额外的模型，没有 API 密钥，也没有遥测。RepoMagpie 的效果取决于你的智能体遵循 skill 的程度；没有 hook 时，安装前的检查也是如此。

![repomagpie ui 中的 Search：输入了 "browser testing"，匹配的笔记连同各自的 Verdict 和匹配到的词一起列出；microsoft/playwright 在列表旁打开，其 Verdict 为 "default for end-to-end tests of web apps"](../assets/screen-search.png)

### 发现

按关键词、关注点和类型在 GitHub 上寻找新仓库，并附上你的看法，把它们加入你的笔记库：使用 `repomagpie discover` 或应用的 Discover 页面。每个结果都会说明它为什么出现，以及你的笔记库中是否已有关于它的笔记。

### 本地应用

`repomagpie ui` 在浏览器中打开你的笔记库，只监听 `127.0.0.1`。Search（搜索）在你输入之前就列出你的笔记，Import（导入）接受你粘贴的列表或你的 GitHub 星标。

Check a package（检查一个包）：安装前你的笔记库怎么说，以及 hook 在每个智能体中会做什么。

![repomagpie ui 中的 Check a package：pdfkit 的避免笔记说明 hook 会根据智能体先询问或拦下第一次尝试；left-pad 没有笔记，所以 hook 保持沉默](../assets/screen-check-package.png)

Suggest for this project（为这个项目推荐）：适合的笔记，以及每条为什么是候选。

![repomagpie ui 中的 Suggest：microsoft/playwright 排在第一，通过依赖 @playwright/test 匹配；pdfkit 排在最后，标为正在使用且有避免笔记，并给出 pdf-lib 和 puppeteer 作为替代](../assets/screen-suggest.png)

以图的形式查看笔记库：笔记、它们的标签、`[[links]]` 和替代方案，可以按领域着色。点击一条笔记，就能在图旁边阅读和编辑它。

![repomagpie ui 中按领域着色的图页面：42 条笔记、13 个标签和 75 个连接；旁边列出连接最多的项，例如 #self-hosting、#ai-agents 和 #frontend](../assets/screen-graph.png)

## 每个智能体得到什么

`repomagpie setup` 在 Linux、Windows 或 macOS 上、使用 Node.js 22.12 或更高版本时为每个智能体设置的内容（[智能体](../agents.md)）：

| 智能体 | MCP | Skill | Hook | 当笔记说要避免某个包时 |
|---|---|---|---|---|
| Claude Code | 是 | 是 | 是 | hook 询问你 |
| Codex CLI | 是 | 是 | 是 | hook 拦下第一次尝试；你的智能体询问你 |
| Cursor | 是 | 是 | 是 | hook 拦下第一次尝试；你的智能体询问你 |
| Gemini CLI | 是 | 是 | 是 | hook 询问你 |
| VS Code (GitHub Copilot) | 是 | 是 | 否 | 没有 hook；由 MCP 服务器和 skill 检查 |
| Antigravity CLI | 是 | 是 | 是 | hook 询问你 |
| Copilot CLI | 是 | 是 | 是 | hook 拦下第一次尝试；你的智能体询问你 |

当一个项目打开了[拦截模式](#拦截模式)，每个有 hook 的智能体每次都会拦下项目笔记库说要避免的包的安装。在 Claude Code 中，[插件](#claude-code-插件)无需 `setup` 就能提供同样的 MCP 服务器、skill 和 hook；它的笔记工具（note tool）在你打开之前保持关闭。Codex CLI 只有在你于 `/hooks` 中信任新的 hook 之后才会运行它。其他支持 MCP 或 [Agent Skills](https://agentskills.io) 的智能体可以使用服务器或 skill：参见[手动设置](../setup-by-hand.md)。这个包没有运行时依赖，包含非 ASCII 字母的路径也能正常工作。

## Claude Code 插件

在 Claude Code 中，插件一步就能安装 skill、MCP 服务器和 hook，不需要 `repomagpie setup`（[安装](#安装)）。在终端中：先运行 `claude plugin marketplace add Varshavia/RepoMagpie`，再运行 `claude plugin install repomagpie@repomagpie`。Claude Code 会从 npm 获取 `repomagpie` 包，版本以这个仓库的插件市场所列的为准。

- **它需要 `PATH` 中有 Node.js 22.12 或更高版本。** 插件按名称启动 `node`，hook 和 MCP 服务器都是如此。请在你启动 Claude Code 的地方运行 `node --version`。
- **笔记工具默认关闭。** 插件会读取你的笔记，但在你于 `/config` 中打开 **Note tool**（插件那一行，"Note tool · repomagpie"）并重启 Claude Code 之前，Claude 无法保存 Verdict。打开之后，Claude 只保存你自己的话，从不替换已有的 Verdict，也不会在每次保存前询问（[决策 0065](../decisions/0065-the-plugin-note-tool-off-by-default.md)）。
- **它读取的笔记库与命令相同：** `~/.magpie`，或者 Claude Code 启动时 `MAGPIE_HOME` 指定的文件夹。
- **它不会添加 `repomagpie` 命令。** 要使用 `repomagpie note`、`ui`、`discover`、`doctor` 以及你的其他智能体，也请安装 npm 包（`npm install -g repomagpie`）。之后，只要插件处于开启状态，`repomagpie setup` 就会跳过 Claude Code，`repomagpie doctor` 会报告插件。
- **之前用 `setup` 设置过？** 两者只保留一个：`repomagpie setup --remove --agents claude-code` 会移除 setup 为 Claude Code 添加的条目。在那之前，`doctor` 会发出警告，而一个你要避免的安装仍然只会询问一次。
- **更新：** 先运行 `claude plugin marketplace update repomagpie`，再运行 `claude plugin update repomagpie@repomagpie`。除非你打开它的自动更新（`/plugin`，Marketplaces），Claude Code 不会自行更新这个插件市场。
- **移除：** `/plugin uninstall repomagpie@repomagpie`。Claude Code 可能会在缓存中保留插件的文件夹；`repomagpie doctor` 把它称为缓存副本（cached copy）。

## RepoMagpie 运行什么、发送什么、获取什么

插件和 npm 安装都一样。所有细节见 [SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends)。

- **安装：** npm（插件则由 Claude Code）从 npm registry 获取 `repomagpie` 包。它没有安装脚本，也没有运行时依赖。
- **hook** 在你的智能体运行每条 shell 命令之前运行（在 Claude Code 中是 `Bash`、`PowerShell` 和 `Monitor` 工具）。Node 启动 `repomagpie hook`，由它读取命令；当命令要安装包时，hook 读取你的笔记库，用你的笔记回应，或者什么也不说。它从不运行这条命令，从不批准它，也从不使用网络。Codex CLI、Cursor 和 Copilot CLI 的 hook 会在你笔记库的 `.cache/` 中保留一条重试记录。
- **MCP 服务器**在你的智能体打开期间运行。智能体启动它，并通过 stdin 和 stdout 与它通信：没有端口，没有网络请求。它的工具读取你的笔记库；`note` 工具只有在你打开它时才会写入你的 Verdict。
- **你运行的命令：**
  - GitHub 的 API（`api.github.com`），只使用只读的 GET 请求：当你把一个 GitHub 仓库交给 `repomagpie note`、`import` 或应用的 Add 页面时，当你用 `repomagpie discover` 或应用的 Discover 页面搜索时，以及当你导入星标时（`repomagpie import --stars` 或应用的 Import 页面）。它们发送该仓库的名称、你的搜索内容或你读取其星标的用户名，如果有 GitHub token 也会发送，但从不发送你的笔记。
  - Hugging Face Hub（`huggingface.co`），只使用只读的 GET 请求：当你把一个 Hugging Face 模型或数据集交给 `repomagpie note`、`import` 或应用的 Add 页面时。它们发送它的名称，如果你设置了 `HF_TOKEN` 也会发送，但从不发送你的笔记。hook 从不连接它。
  - `gh auth token`，只运行一次：当上述操作之一或 `doctor` 需要 token，而 `GITHUB_TOKEN` 和 `GH_TOKEN` 都没有设置时。
  - `repomagpie setup` 在你同意之后，运行你的智能体自己的命令（`claude`、`codex`、`gemini`、`code`）来添加或移除它的条目。`setup` 和 `doctor` 会运行 `claude --version`。
  - `repomagpie ui` 只监听 `127.0.0.1`，并打开你的浏览器。它的 Project 视图在所显示的仓库中运行你本地的 `git`，不做 fetch。
- **从不：** 遥测、自带的模型或 API 密钥、发送你的笔记、安装包，或者运行笔记中出现的命令。

## 与团队共享笔记

项目笔记库是仓库中的一个 `.magpie/` 文件夹，与代码一起提交。RepoMagpie 的 hook 和 `recall` 会为每位贡献者读取它，同时读取每个人自己的笔记库。项目笔记与个人笔记冲突时，以项目笔记为准。

```sh
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --to project
git add .magpie && git commit -m "Add our note on pdfkit"
```

或者把你自己的某条笔记复制过去：`repomagpie adopt pdfkit`。当队友的智能体要运行 `npm install pdfkit` 时，hook 会先询问他们，他们的 `search` 和 `suggest` 也能找到这条笔记。任何能读取这个仓库的人都能读取其中的笔记。其余内容见[团队协作](../teams.md)（英文）：在 pull request 中审查规则，以及出现冲突时会怎样。

### CI 检查

当清单文件添加了项目笔记库说要避免的包时，`repomagpie check` 会失败。它不需要任何智能体，所以也能发现队友手动添加的包。在 pull request 中，`--base origin/main` 只检查该分支新增的包。

```text
$ repomagpie check
pdfkit in package.json: the project journal says to avoid it. Verdict: "avoid: async streams painful; use puppeteer"
1 package the project journal says to avoid, of 3 in the manifests.
```

这里它以退出码 1 结束。[团队协作](../teams.md#the-github-actions-workflow)中有一个可以直接粘贴的 GitHub Actions 工作流。

### 拦截模式

默认情况下，在智能体安装项目笔记库说要避免的包之前，hook 会询问。打开拦截模式（block mode）后，它会直接拦下这次安装：

```text
$ repomagpie init --block-mode on
Block mode is on for this project: the hook stops an agent's install of a package the project journal says to avoid, instead of asking.
Commit .magpie/settings.json so it applies to your team.
```

只有项目笔记库中的避免笔记会拦下安装；你的个人笔记仍然只是询问。如果确实要继续，请在终端中自己运行安装命令，或者在 pull request 中修改这条笔记。应用的 Project 视图中也有同样的开关。

### 在应用中切换项目

在 `repomagpie ui` 中，Project 视图会显示仓库名称，并说明共享笔记是否已提交并推送。**Switch project** 列出你最近用过的仓库，也能打开另一个文件夹。智能体和 hook 不会跟随这个切换：它们使用自己运行所在的文件夹。

![repomagpie ui 中的 Project 视图：github.com 上的 acme/checkout，Switch project 菜单已打开：Recent projects 下是当前的 acme/checkout 和 acme/storefront，以及一个用来打开文件夹的输入框；下方是 "Shared notes are committed." 和 Block mode 开关，再往下是项目笔记库的三条笔记；zod 已打开，并提示你的个人笔记库中也有关于它的笔记](../assets/screen-project.png)

## 与同类工具对比

| 工具 | 它知道什么 | 你何时看到 |
|---|---|---|
| 星标管理器，例如 [Starcat](https://github.com/starcat-app/Starcat) 和 [GithubStarsManager](https://github.com/AmintaCCCP/GithubStarsManager) | 你加过星标的仓库，以及标签和笔记 | 你之后搜索它们时 |
| 供应链扫描器，例如 [Socket Firewall Free](https://github.com/SocketDev/sfw-free) | 来自全球数据的恶意软件、漏洞和流行度 | 安装之前 |
| RepoMagpie | 你和团队的结论 | 安装之前、搜索时，以及开始一个项目时 |

`CLAUDE.md` 中像 "avoid pdfkit" 这样的一行只覆盖一个项目。RepoMagpie 的笔记跨项目有效，会出现在搜索中，hook 会在每次安装时检查它。它不是会话或对话记忆：它记住的是你自己写下的、关于工具的决定。星标列表或 awesome 列表里没有你的智能体能用的观点；笔记里有。RepoMagpie 不是扫描器：它从不声称能检测恶意软件或漏洞，所以请在它旁边再运行一个扫描器（[愿景](../vision.md#non-goals)）。

## 常见问题

<details>
<summary><strong>RepoMagpie 会把我的笔记发送到别处吗？</strong></summary>

不会。你的笔记库是你机器上的 Markdown 文件，也没有遥测。唯一的网络请求是对 GitHub API 的只读调用，发生在你从 GitHub 仓库添加笔记、用 `discover` 搜索或导入星标时：它们发送该仓库的名称、你的搜索内容或你读取其星标的用户名，如果有 GitHub token 也会发送（`GITHUB_TOKEN`、`GH_TOKEN` 或 GitHub CLI 的登录状态），但从不发送你的笔记。还有在你添加关于模型或数据集的笔记时对 Hugging Face Hub 的请求：发送它的名称，如果你设置了 `HF_TOKEN` 也会发送。`repomagpie ui` 只监听 `127.0.0.1`。你的智能体的模型提供商能看到你的智能体读取的笔记。参见 [SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends)。

</details>

<details>
<summary><strong>RepoMagpie 使用 AI 吗？</strong></summary>

它没有自己的模型：它的命令只匹配名称和词语，不调用任何模型。AI 是你已经在用的编程智能体，它通过 skill 和 MCP 工具读取并保存你的笔记。skill 告诉它：绝不替你写 Verdict，绝不删除你没有点名的笔记，绝不在不问你的情况下安装你记录过要避免的包；最后这一点也由 hook 检查。

</details>

<details>
<summary><strong>hook 会阻止安装吗？</strong></summary>

它从不批准安装。当一条笔记说要避免这个包时，hook 会询问你，或者拦下第一次尝试，让你的智能体来询问你（[见表格](#每个智能体得到什么)）；拦下之后，同样的安装在 10 分钟内可以通过。一个项目可以打开[拦截模式](#拦截模式)：这时，对于项目笔记库说要避免的包，hook 会拦下每一次由智能体发起的安装；如果你确实需要，就自己运行安装命令。其他任何笔记，或者 RepoMagpie 自身的错误，都不会拦下安装。参见 [hook 约定](../spec.md#6-hook-contract)。

</details>

<details>
<summary><strong>我的智能体会把我的 GitHub 星标当作建议吗？</strong></summary>

不会。星标是书签，不是决定。`repomagpie import --stars` 在写入任何内容之前会先显示它要导入什么，并把每个加星标的仓库放进你的 inbox，不带 Verdict。在你写下 Verdict 之前，recall 和安装 hook 从不根据这条笔记回答，`catalog` 也会把它排除在外；`search` 和 `suggest` 把它列在最后，并标记为 "starred on GitHub, not reviewed"。应用把这些笔记放在 Inbox 的 Starred 标签页中。参见[决定 0068](../decisions/0068-import-github-stars-into-the-inbox.md)。

</details>

<details>
<summary><strong>如何移除它？</strong></summary>

运行 `repomagpie setup --remove`。它只移除 RepoMagpie 自己的 MCP 条目、hook 和 skill 文件夹，从不用备份覆盖你之后做的修改，并保留你的笔记库和 `setup` 的备份。使用 `--agents` 时，只要还有其他智能体在读取共享的 skill 文件夹，它就会保留。之后，`repomagpie setup --delete-backups` 会在询问后删除备份，`npm uninstall -g repomagpie` 会移除命令。Claude Code 插件：`/plugin uninstall repomagpie@repomagpie`。

</details>

<details>
<summary><strong>团队可以用它约定规则吗？</strong></summary>

可以。项目笔记库，即仓库中的 `.magpie/`，与代码一起提交；每位团队成员的智能体在 `git pull` 之后都会读取它。项目笔记与个人笔记冲突时，以项目笔记为准。在 pull request 中审查规则的修改，并用 `CODEOWNERS` 中的一行让负责人来批准。`repomagpie check` 在 CI 中执行避免笔记，[拦截模式](#拦截模式)让 hook 直接拦下而不是询问。参见[团队协作](../teams.md)（英文）。

</details>

<details>
<summary><strong>我的笔记在哪里？可以手动编辑吗？</strong></summary>

每条笔记是一个带 YAML frontmatter 的 Markdown 文件，位于 `~/.magpie/notes/` 或项目的 `.magpie/notes/` 中（[笔记格式](../note-schema.md)）。可以用任何编辑器编辑：即使缺少字段或章节，RepoMagpie 也能读取手写的笔记，并且从不改写你的章节。设置 `MAGPIE_HOME` 或传入 `--home`，就能把笔记库放在别处。`repomagpie delete` 会把笔记移到笔记库的 `.trash/` 文件夹。

</details>

## 文档

- [Spec](../spec.md)：每个命令、参数和 `--json` 文档（`repomagpie --help` 列出所有命令）
- [智能体](../agents.md)：每个编程智能体支持什么，以及[手动设置](../setup-by-hand.md)
- [团队协作](../teams.md)：项目笔记库、CI 检查和拦截模式
- [笔记格式](../note-schema.md)：笔记的格式
- [本地应用](../ui.md)：界面、API 和安全规则
- [试用 RepoMagpie 一周](../../TESTING.md)：使用 RepoMagpie 一周的步骤，以及如何发送反馈
- [愿景](../vision.md)、[竞品](../competitors.md)和[决策](../decisions/)

## 参与贡献

欢迎报告 bug、提出想法和提交 pull request。[CONTRIBUTING.md](../../CONTRIBUTING.md) 介绍了五分钟完成的环境设置、要运行的测试，以及如何认领一个 issue：可以找带有 [`good first issue`](https://github.com/Varshavia/RepoMagpie/labels/good%20first%20issue) 标签的。每个人都遵守[行为准则](../../CODE_OF_CONDUCT.md)。报告安全漏洞请参见 [SECURITY.md](../../SECURITY.md)。

## 许可证

[MIT](../../LICENSE) © 2026 Yusuf Suat Babacan
