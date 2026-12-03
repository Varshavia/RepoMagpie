<div align="center">

[English](../../README.md) · [Türkçe](README_tr.md) · [Deutsch](README_de.md) · [Español](README_es.md) · [简体中文](README_zh-CN.md) · 日本語

_これは英語版 README の翻訳で、英語版より古い場合があります。正本は英語版 README です。2026-12-02 時点の英語版 README から翻訳しました。_

<img src="../assets/logo.svg" width="96" height="96" alt="RepoMagpie のロゴ：横向きのカササギ">

# RepoMagpie

### コーディングエージェントが、あなたが試したリポジトリと、それをどう思ったかを覚えています。

**RepoMagpie は、あなたが試したオープンソースのリポジトリとツール（ライブラリ、CLI、MCP サーバー、エージェントスキル）を記録する個人ジャーナルで、それぞれにあなた自身の判断が書かれています。コーディングエージェントはツールを選ぶ前にそれを確認します。うまくいったものを提案し、あなたが除外したものの前では止まります。**

[![npm バージョン](https://img.shields.io/npm/v/repomagpie?style=flat-square&logo=npm&color=cb3837)](https://www.npmjs.com/package/repomagpie)
[![MCP サーバー](https://img.shields.io/badge/MCP-server-5c4ee5?style=flat-square&logo=modelcontextprotocol&logoColor=white)](../spec.md#repomagpie-mcp)
[![Node.js 22.12 以降](https://img.shields.io/badge/Node.js-22.12%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#各エージェントに設定されるもの)
[![CI ステータス](https://img.shields.io/github/actions/workflow/status/Varshavia/RepoMagpie/ci.yml?branch=main&style=flat-square&label=CI&logo=githubactions&logoColor=white)](https://github.com/Varshavia/RepoMagpie/actions/workflows/ci.yml?query=branch%3Amain)
[![MIT ライセンス](https://img.shields.io/badge/licence-MIT-f4c430?style=flat-square)](../../LICENSE)

[インストール](#インストール) · [仕組み](#仕組み) · [各エージェントに設定されるもの](#各エージェントに設定されるもの) · [チーム](#チームでメモを共有する) · [よくある質問](#よくある質問) · [ドキュメント](#ドキュメント)

</div>

数か月前、あなたは pdfkit を試して使うのをやめました。今日、エージェントがそれをまたインストールしようとしています。Claude Code では、RepoMagpie のフックがあなた自身のメモを許可の確認画面に表示します：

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

`…` の行は Claude Code 自身の表示で、ここでは省略しています。エージェントにも同じメモが渡され、代わりに puppeteer を提案するよう指示されます。

[7 つのコーディングエージェント](#各エージェントに設定されるもの)で動作します。Claude Code、Codex CLI、Cursor、Gemini CLI などです。すべてローカルで完結します。あなたのマシン上のプレーンな Markdown ファイルで、アカウントもクラウドサーバーもありません。チームでは、同じメモをリポジトリに置いて git で共有できます（[後述](#チームでメモを共有する)）。

**ステータス：** 安定版で、開発が続いています。[変更履歴](../../CHANGELOG.md)にすべてのバージョンが載っています。今後の予定は[ロードマップ](../roadmap.md)をご覧ください。

## インストール

**Claude Code では**、プラグインがスキル、MCP サーバー、フックを 1 回でインストールします。まずマーケットプレイスを追加します：

```text
/plugin marketplace add Varshavia/RepoMagpie
```

次にプラグインをインストールします：

```text
/plugin install repomagpie@repomagpie
```

**どのエージェントでも**、`repomagpie` コマンドをインストールし、コーディングエージェントに設定できます：

```bash
npm install -g repomagpie
repomagpie setup
```

`setup` は変更するファイルを示し、先に確認を求め、編集する各ファイルをバックアップします。`repomagpie setup --dry-run` は計画を表示するだけです（[エージェント](../agents.md)）。そのあと `repomagpie doctor` が、各エージェントで何が接続されているかを表示します。`setup` のバックアップも一覧にします。バックアップにはエージェントの機密情報が含まれることがあります（[SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends)）。`repomagpie setup --delete-backups` で削除できます。

どちらも Node.js 22.12 以降が必要です。プラグインは `repomagpie` コマンドを追加しません。`repomagpie note`、`ui` などを使うには npm パッケージもインストールし、Claude Code にはどちらか一方だけを設定しておいてください（[プラグイン](#claude-code-プラグイン)）。

> [!IMPORTANT]
> RepoMagpie の入手元は、[このリポジトリ](https://github.com/Varshavia/RepoMagpie)（Claude Code プラグインのマーケットプレイスでもあります）、npm パッケージ [`repomagpie`](https://www.npmjs.com/package/repomagpie)、[skills.sh](https://skills.sh/varshavia/repomagpie) のエージェントスキルだけです。インストーラー、`.exe` などのダウンロード、ほかのパッケージ、ほかのウェブサイトはありません。RepoMagpie を名乗るそれ以外のものは、私たちのものではありません（[SECURITY.md](../../SECURITY.md#official-channels)）。

## 仕組み

3 つの部分があります。あなたが記録し、エージェントが思い出し、あなたが次に試すものを発見します。

### 記録する

試したリポジトリとツールのそれぞれについて、あなたの判断を自分の言葉で書きます。いつ使うか、いつ避けるか、代わりに何を使うかです。メモはそれぞれ、あなたが所有する Markdown ファイルです。

```bash
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --type npm --alternative puppeteer
repomagpie note https://github.com/microsoft/playwright-cli "use for agent browser tests" --use-when "an agent checks a web UI"
```

GitHub の URL を指定すると、リポジトリのライセンス、トピック、エージェントスキルも取得します。`--use-when` を付けると、あとで必要なことからメモを探せます。トークンがない場合、GitHub が許可するリクエストは 1 時間に 60 回です。上限を上げるには GitHub CLI でサインインしてください（`gh auth login`）。RepoMagpie はそのログインを使います。または `GITHUB_TOKEN` か `GH_TOKEN` を設定します。Hugging Face のモデルやデータセットも使えます。`repomagpie note https://huggingface.co/openai-community/gpt2` はそのカード、ライセンス、タスク、ダウンロード数、いいね数を取得し、フックは `hf download` をインストールと同じように確認します。アクセス制限（gated）のあるものには `HF_TOKEN` が必要です。エージェントもタスクの終わりに一度だけ、判断をあなたの理由とともに保存するよう提案します。

GitHub ですでにリポジトリにスターを付けていますか？ `repomagpie import --stars` は、何かを書き込む前に何をインポートするかを表示します：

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

スターはそれぞれ Verdict なしで inbox に入ります。あなたが Verdict を書くまではブックマークで、recall とフックがそこから答えることはありません。`repomagpie ui` で inbox をレビューします：Verdict を書き、種類、ドメイン、タグ、評価を設定して、Ctrl+Enter を押します。

![repomagpie ui の inbox レビュー：一覧の上に 4 件の Inbox タブと 3 件の Starred タブがあります。Understand-Anything の Verdict を入力中で、ai と tooling が提案されたドメインとして枠で示され、その下に選べるタグがあります](../assets/screen-inbox-review.png)

### 思い出す

![RepoMagpie の仕組み：エージェントが npm install pdfkit を実行しようとしています。まずスキルまたは MCP ツールの recall が確認し、フックが最後の守りとしてインストールコマンドを確認します。どちらも ~/.magpie の個人ジャーナルと .magpie/ のプロジェクトジャーナルを読みます。あなたの Verdict「avoid: async streams painful; use puppeteer」が返され、エージェントはインストールの前にあなたに確認します。](../assets/how-it-works.svg)

エージェントがツールを選ぶ前に、スキルはあなたのジャーナルを確認するよう指示します。選んでいる間は `search` または `suggest`、インストールの前は `recall` を、MCP ツールまたは `repomagpie` コマンドとして使います。うまくいったものは提案され、メモがそのパッケージを避けるよう言っている場合、エージェントはそのメモをあなたに見せ、先に確認します。エージェントがこの手順を飛ばした場合に備えて、フックがインストールコマンドそのものを確認します。同じコマンドはターミナルでも使えます：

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

エージェントに聞いてみましょう：

- **ブラウザテストには何がある？** エージェントはあなたのジャーナル（journal）を検索し、見つかったメモを Verdict を先頭にして答えます。
- **このプロジェクトのデータベースのセキュリティはどうあるべき？** エージェントは security と database のドメインにあるメモのうちプロジェクトに合うもので答え、その理由を説明します。
- **pdfkit をインストールして。** エージェントはまず recall で確認し、避けるべきというあなたのメモを代替案とともに示し、何かをインストールする前にあなたに確認します。
- **このプロジェクトに合うツールはどれ？** `suggest` がプロジェクトのマニフェストと README を読みます。エージェントは合うメモを選び、使用中の依存関係のうち、あなたが避けるようメモしたものを挙げます。

追加のモデル、API キー、テレメトリーはありません。RepoMagpie の効果は、エージェントがスキルにどれだけ従うかで決まります。フックがない場合は、インストール前の確認もそれに含まれます。

![repomagpie ui の Search：「browser testing」と入力され、一致したメモが Verdict と一致した単語とともに一覧になっています。microsoft/playwright が一覧の横で開いていて、その Verdict は「default for end-to-end tests of web apps」です](../assets/screen-search.png)

### 発見する

GitHub でキーワード、関心事、種類から新しいリポジトリを探し、あなたの見方を添えてジャーナルに追加します：`repomagpie discover` またはアプリの Discover ページで行えます。各結果には、それが表示される理由と、あなたのジャーナルにすでにメモがあるかどうかが示されます。

### ローカルアプリ

`repomagpie ui` はあなたのジャーナルをブラウザで開きます。待ち受けるのは `127.0.0.1` だけです。Search（検索）は入力する前からメモを一覧にし、Import（インポート）は貼り付けたリストや GitHub のスターを受け付けます。

Check a package（パッケージを確認）：インストールの前にジャーナルが何と言っているか、そして各エージェントでフックが何をするか。

![repomagpie ui の Check a package：pdfkit を避けるメモについて、エージェントによってフックが先に確認するか最初の試行を止めるかが示されています。left-pad にはメモがないので、フックは何もしません](../assets/screen-check-package.png)

Suggest for this project（このプロジェクトへの提案）：合うメモと、それぞれが候補である理由。

![repomagpie ui の Suggest：@playwright/test という依存関係で一致した microsoft/playwright が先頭に、使用中で避けるメモのある pdfkit が最後にあり、代わりに pdf-lib と puppeteer が示されています](../assets/screen-suggest.png)

ジャーナルをグラフで見られます：メモ、そのタグ、`[[links]]`、代替案を表示し、必要ならドメインごとに色分けします。メモをクリックすると、グラフの横で読んで編集できます。

![repomagpie ui のグラフページ（ドメインごとに色分け）：42 件のメモ、13 個のタグ、75 本のつながり。#self-hosting、#ai-agents、#frontend など、つながりの多いものが横に一覧表示されています](../assets/screen-graph.png)

## 各エージェントに設定されるもの

Linux、Windows、macOS で Node.js 22.12 以降を使う場合に、`repomagpie setup` が各エージェントに設定するもの（[エージェント](../agents.md)）：

| エージェント | MCP | スキル | フック | メモがパッケージを避けるよう言っている場合 |
|---|---|---|---|---|
| Claude Code | あり | あり | あり | フックがあなたに確認します |
| Codex CLI | あり | あり | あり | フックが最初の試行を止め、エージェントがあなたに確認します |
| Cursor | あり | あり | あり | フックが最初の試行を止め、エージェントがあなたに確認します |
| Gemini CLI | あり | あり | あり | フックがあなたに確認します |
| VS Code (GitHub Copilot) | あり | あり | なし | フックはありません。MCP サーバーとスキルが確認します |
| Antigravity CLI | あり | あり | あり | フックがあなたに確認します |
| Copilot CLI | あり | あり | あり | フックが最初の試行を止め、エージェントがあなたに確認します |

プロジェクトの[ブロックモード](#ブロックモード)がオンのときは、フックのあるすべてのエージェントが、プロジェクトジャーナルが避けるよう言っているパッケージのインストールを毎回止めます。Claude Code では、[プラグイン](#claude-code-プラグイン)が `setup` なしで同じ MCP サーバー、スキル、フックを提供します。メモツール（note tool）は、あなたがオンにするまでオフです。Codex CLI は、新しいフックを `/hooks` で信頼したあとでないと実行しません。MCP や [Agent Skills](https://agentskills.io) に対応するほかのエージェントも、サーバーやスキルを使えます：[手動セットアップ](../setup-by-hand.md)をご覧ください。このパッケージには実行時の依存関係がなく、ASCII 以外の文字を含むパスでも動作します。

## Claude Code プラグイン

Claude Code では、プラグインがスキル、MCP サーバー、フックを 1 回でインストールします。`repomagpie setup` は不要です（[インストール](#インストール)）。ターミナルからは、`claude plugin marketplace add Varshavia/RepoMagpie` のあとに `claude plugin install repomagpie@repomagpie` を実行します。Claude Code は `repomagpie` パッケージを npm から、このリポジトリのマーケットプレイスが指定するバージョンで取得します。

- **`PATH` に Node.js 22.12 以降が必要です。** プラグインは、フックと MCP サーバーのどちらでも `node` を名前で起動します。Claude Code を起動する場所で `node --version` を実行してください。
- **メモツールは既定でオフです。** プラグインはメモを読みますが、`/config` で **Note tool**（プラグインの行、"Note tool · repomagpie"）をオンにして Claude Code を再起動するまで、Claude は Verdict を保存できません。オンにすると、Claude はあなたの言葉だけを保存し、Verdict を置き換えることはなく、保存のたびに確認することもありません（[意思決定 0065](../decisions/0065-the-plugin-note-tool-off-by-default.md)）。
- **コマンドと同じジャーナルを読みます：** `~/.magpie`、または Claude Code の起動時に `MAGPIE_HOME` が指すフォルダーです。
- **`repomagpie` コマンドは追加しません。** `repomagpie note`、`ui`、`discover`、`doctor` やほかのエージェントのために、npm パッケージもインストールしてください（`npm install -g repomagpie`）。そうすると、プラグインがオンの間は `repomagpie setup` が Claude Code を飛ばし、`repomagpie doctor` がプラグインを報告します。
- **以前に `setup` で設定しましたか？** どちらか一方を残してください：`repomagpie setup --remove --agents claude-code` が setup の Claude Code 用エントリーを取り除きます。それまでは `doctor` が警告し、避けるインストールでも確認は 1 回だけです。
- **更新するには：** `claude plugin marketplace update repomagpie` のあとに `claude plugin update repomagpie@repomagpie` を実行します。自動更新（`/plugin`、Marketplaces）をオンにしない限り、Claude Code はこのマーケットプレイスを自動では更新しません。
- **削除するには：** `/plugin uninstall repomagpie@repomagpie`。Claude Code はプラグインのフォルダーをキャッシュに残すことがあります。`repomagpie doctor` はそれをキャッシュのコピー（cached copy）と呼びます。

## RepoMagpie が実行するもの、送信するもの、取得するもの

プラグインでも npm でのインストールでも同じです。詳細はすべて [SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends) にあります。

- **インストール：** npm（プラグインの場合は Claude Code）が npm レジストリから `repomagpie` パッケージを取得します。インストールスクリプトも実行時の依存関係もありません。
- **フック**は、エージェントがシェルコマンドを実行する前に毎回動きます（Claude Code では `Bash`、`PowerShell`、`Monitor` ツール）。Node が `repomagpie hook` を起動し、それがコマンドを読みます。コマンドがパッケージをインストールするものなら、フックはジャーナルを読み、あなたのメモで答えるか、何も返しません。コマンドを実行することも、承認することも、ネットワークを使うこともありません。Codex CLI、Cursor、Copilot CLI のフックは、ジャーナルの `.cache/` に再試行の記録を残します。
- **MCP サーバー**は、エージェントが開いている間だけ動きます。エージェントがそれを起動し、stdin と stdout でやり取りします。ポートもネットワークリクエストもありません。そのツールはジャーナルを読み、`note` ツールは、あなたがオンにしたときだけ Verdict を書き込みます。
- **あなたが実行するコマンド：**
  - GitHub の API（`api.github.com`）への読み取り専用の GET リクエスト：`repomagpie note`、`import`、アプリの Add ページに GitHub リポジトリを渡したとき、`repomagpie discover` やアプリの Discover ページで検索したとき、そしてスターをインポートしたとき（`repomagpie import --stars` またはアプリの Import ページ）です。送られるのはそのリポジトリ名、検索内容、またはスターを読み取るユーザーのログイン名と、GitHub トークンがあればそのトークンで、メモが送られることはありません。
  - Hugging Face Hub（`huggingface.co`）への読み取り専用の GET リクエスト：`repomagpie note`、`import`、アプリの Add ページに Hugging Face のモデルやデータセットを渡したときです。送られるのはその名前と、設定していれば `HF_TOKEN` で、メモが送られることはありません。フックが接続することはありません。
  - `gh auth token` を 1 回：上記のいずれか、または `doctor` がトークンを必要とし、`GITHUB_TOKEN` も `GH_TOKEN` も設定されていないときです。
  - `repomagpie setup` は、あなたの承認のあとで、エージェント自身のコマンド（`claude`、`codex`、`gemini`、`code`）を実行してエントリーを追加または削除します。`setup` と `doctor` は `claude --version` を実行します。
  - `repomagpie ui` は `127.0.0.1` でのみ待ち受け、ブラウザーを開きます。その Project ビューは、表示しているリポジトリでローカルの `git` を実行し、fetch はしません。
- **決してしないこと：** テレメトリー、独自のモデルや API キー、メモの送信、パッケージのインストール、メモに書かれたコマンドの実行。

## チームでメモを共有する

プロジェクトジャーナルはリポジトリ内の `.magpie/` フォルダーで、コードと一緒にコミットされます。RepoMagpie のフックと `recall` は、各メンバー自身のジャーナルと並べて、すべてのコントリビューターに対してそれを読みます。プロジェクトのメモと個人のメモが食い違うときは、プロジェクトのメモが優先されます。

```sh
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --to project
git add .magpie && git commit -m "Add our note on pdfkit"
```

または、自分のメモをそこにコピーします：`repomagpie adopt pdfkit`。チームメイトのエージェントが `npm install pdfkit` を実行しようとすると、フックがまずその人に確認し、その人の `search` と `suggest` もそのメモを見つけます。リポジトリを読める人は誰でも、そのメモを読めます。そのほかのこと（プルリクエストでのルールのレビュー、食い違ったときの扱い）は[チームで使う](../teams.md)（英語）にあります。

### CI でのチェック

`repomagpie check` は、プロジェクトジャーナルが避けるよう言っているパッケージをマニフェストが追加したときに失敗します。エージェントを必要としないので、チームメイトが手で追加したパッケージも見つけます。プルリクエストでは、`--base origin/main` がそのブランチで追加されたパッケージだけをチェックします。

```text
$ repomagpie check
pdfkit in package.json: the project journal says to avoid it. Verdict: "avoid: async streams painful; use puppeteer"
1 package the project journal says to avoid, of 3 in the manifests.
```

この例では終了コード 1 で終わります。貼り付けて使える GitHub Actions のワークフローは[チームで使う](../teams.md#the-github-actions-workflow)にあります。

### ブロックモード

既定では、プロジェクトジャーナルが避けるよう言っているパッケージをエージェントがインストールしようとすると、フックが確認します。ブロックモード（block mode）をオンにすると、確認の代わりにインストールを止めます：

```text
$ repomagpie init --block-mode on
Block mode is on for this project: the hook stops an agent's install of a package the project journal says to avoid, instead of asking.
Commit .magpie/settings.json so it applies to your team.
```

インストールを止めるのはプロジェクトジャーナルの「避ける」メモだけで、個人のメモでは引き続き確認されます。あえて進めるには、自分のターミナルでインストールを実行するか、プルリクエストでメモを変更します。アプリの Project ビューにも同じスイッチがあります。

### アプリでプロジェクトを切り替える

`repomagpie ui` の Project ビューには、リポジトリ名と、共有メモがコミット・プッシュ済みかどうかが表示されます。**Switch project** は最近使ったリポジトリを一覧にし、別のフォルダーを開くこともできます。エージェントとフックはこの切り替えに従いません。それぞれが動いているフォルダーを使います。

![repomagpie ui の Project ビュー：github.com の acme/checkout で、Switch project メニューが開いています。Recent projects に現在の acme/checkout と acme/storefront、フォルダーを開く入力欄があり、その下に「Shared notes are committed.」と Block mode のスイッチ、さらにプロジェクトジャーナルの 3 件のメモがあります。zod が開いていて、個人ジャーナルにもメモがあることが示されています](../assets/screen-project.png)

## ほかのツールとの比較

| ツール | 知っていること | 目にするタイミング |
|---|---|---|
| スター管理ツール（[Starcat](https://github.com/starcat-app/Starcat)、[GithubStarsManager](https://github.com/AmintaCCCP/GithubStarsManager) など） | スターを付けたリポジトリと、そのタグやメモ | あとで検索するとき |
| サプライチェーンスキャナー（[Socket Firewall Free](https://github.com/SocketDev/sfw-free) など） | 世界規模のデータに基づくマルウェア、脆弱性、人気度 | インストールの前 |
| RepoMagpie | あなたとチームの判断 | インストールの前、検索するとき、プロジェクトを始めるとき |

`CLAUDE.md` に書いた "avoid pdfkit" のような 1 行は、1 つのプロジェクトにしか効きません。RepoMagpie のメモはプロジェクトをまたいで効き、検索にも表示され、フックがインストールのたびに確認します。セッションや会話の記憶ではありません。あなた自身が書いた、ツールについての判断を覚えます。スターのリストや awesome リストには、エージェントが使える意見がありません。メモにはあります。RepoMagpie はスキャナーではありません。マルウェアや脆弱性を検出するとは決して主張しないので、スキャナーも併用してください（[ビジョン](../vision.md#non-goals)）。

## よくある質問

<details>
<summary><strong>RepoMagpie はメモをどこかに送りますか？</strong></summary>

いいえ。ジャーナルはあなたのマシン上の Markdown ファイルで、テレメトリーはありません。ネットワークリクエストは、GitHub リポジトリからメモを追加するとき、`discover` で検索するとき、スターをインポートするときの、GitHub API への読み取り専用の呼び出しだけです。送られるのはそのリポジトリ名、検索内容、またはスターを読み取るユーザーのログイン名と、GitHub トークンがあればそのトークン（`GITHUB_TOKEN`、`GH_TOKEN`、または GitHub CLI のログイン）で、メモが送られることはありません。モデルやデータセットのメモを追加するときは Hugging Face Hub にも接続し、その名前と、設定していれば `HF_TOKEN` を送ります。`repomagpie ui` は `127.0.0.1` でのみ待ち受けます。エージェントが読んだメモは、そのエージェントのモデル提供元にも見えます。[SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends) をご覧ください。

</details>

<details>
<summary><strong>RepoMagpie は AI を使いますか？</strong></summary>

独自のモデルは使いません。コマンドは名前と単語を照合するだけで、モデルを呼び出しません。AI はあなたがすでに使っているコーディングエージェントで、スキルと MCP ツールを通じてメモを読み、保存します。スキルはエージェントに対して、あなたの代わりに Verdict を書かないこと、あなたが名前を挙げていないメモを削除しないこと、避けるようメモしたパッケージをあなたに確認せずにインストールしないことを指示します。最後の点はフックも確認します。

</details>

<details>
<summary><strong>フックはインストールをブロックしますか？</strong></summary>

インストールを承認することはありません。メモがそのパッケージを避けるよう言っている場合、フックはあなたに確認するか、最初の試行を止めてエージェントがあなたに確認するようにします（[表](#各エージェントに設定されるもの)）。止めたあと 10 分間は、同じインストールが通ります。プロジェクトは[ブロックモード](#ブロックモード)をオンにできます。その場合、プロジェクトジャーナルが避けるよう言っているパッケージのインストールを、フックはエージェントからのものすべてについて止めます。それでも必要なら、自分でインストールを実行します。それ以外のメモや RepoMagpie のエラーで、インストールが止まることはありません。[フックの仕様](../spec.md#6-hook-contract)をご覧ください。

</details>

<details>
<summary><strong>エージェントは GitHub のスターをおすすめとして扱いますか？</strong></summary>

いいえ。スターはブックマークであって、決定ではありません。`repomagpie import --stars` は何かを書き込む前に何をインポートするかを表示し、スターを付けた各リポジトリを Verdict なしで inbox に入れます。あなたが Verdict を書くまで、recall とインストールフックがそのメモから答えることはなく、`catalog` もそれを除外します。`search` と `suggest` はそれを最後に、"starred on GitHub, not reviewed" の印を付けて表示します。アプリはこれらのメモを Inbox の Starred タブにまとめます。[決定 0068](../decisions/0068-import-github-stars-into-the-inbox.md) をご覧ください。

</details>

<details>
<summary><strong>どうやって削除しますか？</strong></summary>

`repomagpie setup --remove` を実行します。RepoMagpie 自身の MCP エントリー、フック、スキルフォルダーだけを取り除き、あとから加えた変更の上にバックアップを書き戻すことはなく、ジャーナルと `setup` のバックアップは残します。`--agents` を付けた場合、共有のスキルフォルダーは、ほかのエージェントがまだ読んでいる間は残ります。そのあと `repomagpie setup --delete-backups` が確認のうえバックアップを削除し、`npm uninstall -g repomagpie` がコマンドを削除します。Claude Code プラグインは `/plugin uninstall repomagpie@repomagpie` で削除します。

</details>

<details>
<summary><strong>チームでルールを決めるのに使えますか？</strong></summary>

はい。プロジェクトジャーナル（リポジトリ内の `.magpie/`）はコードと一緒にコミットされ、チームの各メンバーのエージェントは `git pull` の後にそれを読みます。プロジェクトのメモと個人のメモが食い違うときは、プロジェクトのメモが優先されます。ルールの変更はプルリクエストでレビューし、`CODEOWNERS` の 1 行でリーダーが承認するようにします。`repomagpie check` は「避ける」メモを CI で守らせ、[ブロックモード](#ブロックモード)はフックに確認ではなく停止をさせます。詳しくは[チームで使う](../teams.md)（英語）をご覧ください。

</details>

<details>
<summary><strong>メモはどこにありますか？手で編集できますか？</strong></summary>

各メモは YAML フロントマター付きの Markdown ファイルで、`~/.magpie/notes/` またはプロジェクトの `.magpie/notes/` にあります（[メモのスキーマ](../note-schema.md)）。どのエディターでも編集できます。RepoMagpie は、フィールドやセクションが欠けていても手書きのメモを読み、あなたのセクションを書き換えることはありません。ジャーナルを別の場所に置くには、`MAGPIE_HOME` を設定するか `--home` を渡します。`repomagpie delete` はメモをジャーナルの `.trash/` フォルダーに移動します。

</details>

## ドキュメント

- [Spec](../spec.md)：すべてのコマンド、フラグ、`--json` ドキュメント（`repomagpie --help` でコマンドを一覧できます）
- [エージェント](../agents.md)：各コーディングエージェントが対応している内容と、[手動セットアップ](../setup-by-hand.md)
- [チームで使う](../teams.md)：プロジェクトジャーナル、CI でのチェック、ブロックモード
- [メモのスキーマ](../note-schema.md)：メモの形式
- [ローカルアプリ](../ui.md)：画面、API、セキュリティのルール
- [RepoMagpie を 1 週間試す](../../TESTING.md)：RepoMagpie を 1 週間使う手順と、フィードバックの送り方
- [ビジョン](../vision.md)、[競合](../competitors.md)、[意思決定](../decisions/)

## コントリビュート

バグ報告、アイデア、プルリクエストを歓迎します。[CONTRIBUTING.md](../../CONTRIBUTING.md) に、5 分で終わるセットアップ、実行するテスト、issue の担当の仕方が書かれています。[`good first issue`](https://github.com/Varshavia/RepoMagpie/labels/good%20first%20issue) のラベルが付いたものを探してください。全員が[行動規範](../../CODE_OF_CONDUCT.md)に従います。脆弱性の報告については [SECURITY.md](../../SECURITY.md) をご覧ください。

## ライセンス

[MIT](../../LICENSE) © 2026 Yusuf Suat Babacan
