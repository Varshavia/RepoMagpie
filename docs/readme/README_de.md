<div align="center">

[English](../../README.md) · [Türkçe](README_tr.md) · Deutsch · [Español](README_es.md) · [简体中文](README_zh-CN.md) · [日本語](README_ja.md)

_Dies ist eine Übersetzung des englischen README und kann ihm hinterherhinken; maßgeblich ist das englische README. Übersetzt vom englischen README mit Stand 2026-12-02._

<img src="../assets/logo.svg" width="96" height="96" alt="RepoMagpie-Logo: eine Elster im Profil">

# RepoMagpie

### Dein Coding-Agent merkt sich die Repos, die du ausprobiert hast, und was du von ihnen gehalten hast.

**RepoMagpie ist dein persönliches Journal der Open-Source-Repos und -Tools, die du ausprobiert hast (Bibliotheken, CLIs, MCP-Server, Agent-Skills), mit deinem eigenen Urteil zu jedem. Dein Coding-Agent prüft es, bevor er ein Tool auswählt: Er schlägt vor, was bei dir funktioniert hat, und hält bei dem an, was du ausgeschlossen hast.**

[![npm-Version](https://img.shields.io/npm/v/repomagpie?style=flat-square&logo=npm&color=cb3837)](https://www.npmjs.com/package/repomagpie)
[![MCP-Server](https://img.shields.io/badge/MCP-server-5c4ee5?style=flat-square&logo=modelcontextprotocol&logoColor=white)](../spec.md#repomagpie-mcp)
[![Node.js 22.12 oder neuer](https://img.shields.io/badge/Node.js-22.12%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#was-jeder-agent-bekommt)
[![CI-Status](https://img.shields.io/github/actions/workflow/status/Varshavia/RepoMagpie/ci.yml?branch=main&style=flat-square&label=CI&logo=githubactions&logoColor=white)](https://github.com/Varshavia/RepoMagpie/actions/workflows/ci.yml?query=branch%3Amain)
[![MIT-Lizenz](https://img.shields.io/badge/licence-MIT-f4c430?style=flat-square)](../../LICENSE)

[Installation](#installation) · [So funktioniert es](#so-funktioniert-es) · [Was jeder Agent bekommt](#was-jeder-agent-bekommt) · [Teams](#teile-notizen-mit-deinem-team) · [FAQ](#faq) · [Dokumentation](#dokumentation)

</div>

Vor Monaten hast du pdfkit ausprobiert und aufgegeben. Heute will dein Agent es wieder installieren. In Claude Code setzt der Hook von RepoMagpie deine eigene Notiz in die Rückfrage zur Berechtigung:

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

Die Zeilen mit `…` sind die von Claude Code selbst, hier ausgelassen. Dein Agent bekommt dieselbe Notiz und die Anweisung, stattdessen puppeteer anzubieten.

Es funktioniert in [sieben Coding-Agents](#was-jeder-agent-bekommt), darunter Claude Code, Codex CLI, Cursor und Gemini CLI. Alles bleibt lokal: einfache Markdown-Dateien auf deinem Rechner, kein Konto, kein Cloud-Server. Für Teams können dieselben Notizen im Repository liegen und über git geteilt werden ([unten](#teile-notizen-mit-deinem-team)).

**Status:** stabil und in aktiver Entwicklung. Das [Changelog](../../CHANGELOG.md) listet jede Version auf; die [Roadmap](../roadmap.md) zeigt, was als Nächstes kommt.

## Installation

**In Claude Code** installiert das Plugin den Skill, den MCP-Server und den Hook in einem Schritt. Füge zuerst den Marketplace hinzu:

```text
/plugin marketplace add Varshavia/RepoMagpie
```

Installiere dann das Plugin:

```text
/plugin install repomagpie@repomagpie
```

**In jedem Agent** installierst du den Befehl `repomagpie` und richtest ihn in deinen Coding-Agents ein:

```bash
npm install -g repomagpie
repomagpie setup
```

`setup` zeigt, welche Dateien es ändern wird, fragt zuerst und sichert jede Datei, die es bearbeitet; `repomagpie setup --dry-run` zeigt nur den Plan ([Agents](../agents.md)). Danach zeigt `repomagpie doctor`, was in jedem Agent eingerichtet ist. Es listet auch die Sicherungen von `setup` auf, die Geheimnisse deiner Agents enthalten können ([SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends)); `repomagpie setup --delete-backups` löscht sie.

Beides braucht Node.js 22.12 oder neuer. Das Plugin fügt den Befehl `repomagpie` nicht hinzu: Für `repomagpie note`, `ui` und den Rest installierst du auch das npm-Paket, und in Claude Code behältst du nur eins von beiden eingerichtet ([das Plugin](#das-plugin-für-claude-code)).

> [!IMPORTANT]
> RepoMagpie kommt nur aus [diesem Repository](https://github.com/Varshavia/RepoMagpie) (zugleich der Marketplace des Plugins für Claude Code), dem npm-Paket [`repomagpie`](https://www.npmjs.com/package/repomagpie) und dem Agent-Skill auf [skills.sh](https://skills.sh/varshavia/repomagpie). Es gibt keine Installer, keine `.exe` und keine anderen Downloads, keine anderen Pakete und keine andere Website: Alles andere, was sich RepoMagpie nennt, ist nicht von uns ([SECURITY.md](../../SECURITY.md#official-channels)).

## So funktioniert es

Drei Teile: Du merkst dir etwas, dein Agent erinnert sich, und du entdeckst, was du als Nächstes ausprobierst.

### Merken

Schreib zu jedem Repo und Tool, das du ausprobierst, dein Urteil in deinen eigenen Worten: wann man es nutzt, wann man es meidet und was man stattdessen nimmt. Jede Notiz ist eine Markdown-Datei, die dir gehört.

```bash
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --type npm --alternative puppeteer
repomagpie note https://github.com/microsoft/playwright-cli "use for agent browser tests" --use-when "an agent checks a web UI"
```

Eine GitHub-URL holt auch die Lizenz, die Topics und die Agent-Skills des Repositorys, und mit `--use-when` findest du die Notiz später über das, was du brauchst. Ohne Token erlaubt GitHub 60 Anfragen pro Stunde. Für ein höheres Limit meldest du dich mit der GitHub CLI an (`gh auth login`): RepoMagpie nutzt diese Anmeldung. Oder setz `GITHUB_TOKEN` oder `GH_TOKEN`. Ein Modell oder Datensatz von Hugging Face geht auch: `repomagpie note https://huggingface.co/openai-community/gpt2` holt seine Karte, Lizenz, Aufgabe, Downloads und Likes, und der Hook prüft `hf download` wie eine Installation. Ein zugangsbeschränktes (gated) braucht `HF_TOKEN`. Dein Agent bietet außerdem einmal am Ende einer Aufgabe an, eine Entscheidung mit deiner Begründung zu speichern.

Schon Repos auf GitHub mit einem Stern markiert? `repomagpie import --stars` zeigt, was es importieren würde, bevor es etwas schreibt:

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

Jeder Stern landet ohne Verdict in deiner inbox. Bis du eins schreibst, ist er ein Lesezeichen: recall und der Hook antworten nie daraus. Prüfe die inbox in `repomagpie ui`: Schreib das Verdict, setz Art, Bereiche, Tags und Bewertung, und drück Strg+Enter.

![Die Prüfung der inbox in repomagpie ui: über der Liste der Tab Inbox mit vier Notizen und der Tab Starred mit drei; das Verdict für Understand-Anything wird getippt, ai und tooling sind als vorgeschlagene Bereiche umrandet, darunter Tags zur Auswahl](../assets/screen-inbox-review.png)

### Erinnern

![So funktioniert RepoMagpie: Dein Agent will npm install pdfkit ausführen; zuerst prüft der Skill oder das MCP-Tool recall, und der Hook prüft den Installationsbefehl als Absicherung; beide lesen dein persönliches Journal in ~/.magpie und das Projekt-Journal in .magpie/; dein Verdict, "avoid: async streams painful; use puppeteer", kommt zurück, und dein Agent fragt dich vor der Installation.](../assets/how-it-works.svg)

Bevor dein Agent ein Tool auswählt, sagt ihm der Skill, deine Journals zu prüfen: `search` oder `suggest` bei der Auswahl und `recall` vor einer Installation, als MCP-Tools oder `repomagpie`-Befehle. Was bei dir funktioniert hat, wird vorgeschlagen; wenn eine Notiz sagt, das Paket zu meiden, zeigt dein Agent sie dir und fragt zuerst. Der Hook prüft den Installationsbefehl selbst, falls der Agent diesen Schritt auslässt. Dieselben Befehle funktionieren in deinem Terminal:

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

Frag deinen Agent:

- **Was habe ich für Browser-Tests?** Dein Agent durchsucht deine Journals und antwortet mit den Notizen, die er findet, das Verdict zuerst.
- **Wie sollte Datenbanksicherheit in diesem Projekt funktionieren?** Dein Agent antwortet mit deinen Notizen in den Bereichen security und database, die zum Projekt passen, und sagt, warum.
- **Installier pdfkit.** Dein Agent ruft zuerst die Notiz ab, zeigt deine Notiz zum Meiden mit ihren Alternativen und fragt dich, bevor er irgendetwas installiert.
- **Welche meiner Tools passen zu diesem Projekt?** `suggest` liest die Manifeste und das README des Projekts; dein Agent wählt die passenden Notizen aus und nennt jede genutzte Abhängigkeit, die du als zu meiden notiert hast.

Es gibt kein zusätzliches Modell, keinen API-Schlüssel und keine Telemetrie. RepoMagpie funktioniert so gut, wie dein Agent dem Skill folgt; ohne Hook gilt das auch für die Prüfung vor einer Installation.

![Search in repomagpie ui: "browser testing" ist eingetippt, die passenden Notizen stehen mit ihrem Verdict und den Wörtern, die gepasst haben, in der Liste; microsoft/playwright ist daneben geöffnet, mit dem Verdict "default for end-to-end tests of web apps"](../assets/screen-search.png)

### Entdecken

Finde neue Repos auf GitHub nach Wörtern, Thema und Art, und füge sie mit deiner Einschätzung deinem Journal hinzu: `repomagpie discover` oder die Seite Discover der App. Jedes Ergebnis sagt, warum es da ist und ob eins deiner Journals schon eine Notiz dazu hat.

### Die lokale App

`repomagpie ui` öffnet deine Journals im Browser, nur auf `127.0.0.1`. Search (Suche) listet deine Notizen, bevor du tippst, und Import nimmt eine Liste an, die du einfügst, oder deine GitHub-Sterne.

Check a package (Paket prüfen): was deine Journals vor einer Installation sagen und was der Hook in jedem Agent tut.

![Check a package in repomagpie ui: Die Notiz zum Meiden von pdfkit sagt, dass der Hook je nach Agent zuerst fragt oder den ersten Versuch stoppt; left-pad hat keine Notiz, also bleibt der Hook still](../assets/screen-check-package.png)

Suggest for this project (Vorschläge für dieses Projekt): die passenden Notizen und warum jede ein Kandidat ist.

![Suggest in repomagpie ui: microsoft/playwright zuerst, gefunden über die Abhängigkeit @playwright/test; pdfkit zuletzt, als genutzt mit einer Notiz zum Meiden, mit pdf-lib und puppeteer stattdessen](../assets/screen-suggest.png)

Sieh ein Journal als Graph: Notizen, ihre Tags, `[[links]]` und Alternativen, auf Wunsch nach Bereich eingefärbt. Klick auf eine Notiz, um sie neben dem Graph zu lesen und zu bearbeiten.

![Die Graph-Seite in repomagpie ui, nach Bereich eingefärbt: 42 Notizen, 13 Tags und 75 Verbindungen; die am stärksten verbundenen, etwa #self-hosting, #ai-agents und #frontend, daneben aufgelistet](../assets/screen-graph.png)

## Was jeder Agent bekommt

Was `repomagpie setup` in jedem Agent einrichtet, unter Linux, Windows oder macOS mit Node.js 22.12 oder neuer ([Agents](../agents.md)):

| Agent | MCP | Skill | Hook | Wenn eine Notiz sagt, ein Paket zu meiden |
|---|---|---|---|---|
| Claude Code | ja | ja | ja | der Hook fragt dich |
| Codex CLI | ja | ja | ja | der Hook stoppt den ersten Versuch; dein Agent fragt dich |
| Cursor | ja | ja | ja | der Hook stoppt den ersten Versuch; dein Agent fragt dich |
| Gemini CLI | ja | ja | ja | der Hook fragt dich |
| VS Code (GitHub Copilot) | ja | ja | nein | kein Hook; der MCP-Server und der Skill prüfen es |
| Antigravity CLI | ja | ja | ja | der Hook fragt dich |
| Copilot CLI | ja | ja | ja | der Hook stoppt den ersten Versuch; dein Agent fragt dich |

Ist der [Blockiermodus](#blockiermodus) eines Projekts an, stoppt jeder Agent mit Hook jedes Mal die Installation eines Pakets, das das Projekt-Journal zu meiden sagt. In Claude Code gibt dir [das Plugin](#das-plugin-für-claude-code) denselben MCP-Server, Skill und Hook ohne `setup`; sein Note-Tool ist aus, bis du es einschaltest. Codex CLI führt einen neuen Hook erst aus, wenn du ihm in `/hooks` vertraust. Andere Agents mit MCP oder [Agent Skills](https://agentskills.io) können den Server oder den Skill nutzen: siehe [Einrichtung von Hand](../setup-by-hand.md). Das Paket hat keine Laufzeitabhängigkeiten, und Pfade mit Buchstaben außerhalb von ASCII funktionieren.

## Das Plugin für Claude Code

In Claude Code installiert das Plugin den Skill, den MCP-Server und den Hook in einem Schritt, ohne `repomagpie setup` ([Installation](#installation)). Im Terminal: `claude plugin marketplace add Varshavia/RepoMagpie`, dann `claude plugin install repomagpie@repomagpie`. Claude Code holt das Paket `repomagpie` von npm, in der Version, die der Marketplace dieses Repositorys angibt.

- **Es braucht Node.js 22.12 oder neuer im `PATH`.** Das Plugin startet `node` über den Namen, für den Hook und für den MCP-Server. Führ `node --version` dort aus, wo du Claude Code startest.
- **Das Note-Tool ist standardmäßig aus.** Das Plugin liest deine Notizen, aber Claude kann kein Verdict speichern, bis du in `/config` **Note tool** einschaltest (die Zeile des Plugins, "Note tool · repomagpie") und Claude Code neu startest. Danach speichert Claude nur deine Worte, ersetzt nie ein Verdict und fragt nicht vor jedem Speichern ([Entscheidung 0065](../decisions/0065-the-plugin-note-tool-off-by-default.md)).
- **Es liest dasselbe Journal wie der Befehl:** `~/.magpie` oder den Ordner, den `MAGPIE_HOME` beim Start von Claude Code nennt.
- **Es fügt den Befehl `repomagpie` nicht hinzu.** Für `repomagpie note`, `ui`, `discover`, `doctor` und deine anderen Agents installierst du auch das npm-Paket (`npm install -g repomagpie`). `repomagpie setup` überspringt Claude Code dann, solange das Plugin an ist, und `repomagpie doctor` meldet das Plugin.
- **Vorher mit `setup` eingerichtet?** Behalte eins von beiden: `repomagpie setup --remove --agents claude-code` entfernt die Einträge von setup für Claude Code. Bis dahin warnt `doctor`, und eine gemiedene Installation bekommt trotzdem nur eine Rückfrage.
- **Zum Aktualisieren:** `claude plugin marketplace update repomagpie`, dann `claude plugin update repomagpie@repomagpie`. Claude Code aktualisiert diesen Marketplace nicht von selbst, außer du schaltest sein automatisches Update ein (`/plugin`, Marketplaces).
- **Zum Entfernen:** `/plugin uninstall repomagpie@repomagpie`. Claude Code behält den Ordner des Plugins eventuell in seinem Cache; `repomagpie doctor` nennt ihn eine zwischengespeicherte Kopie (cached copy).

## Was RepoMagpie ausführt, sendet und abruft

Gleich für das Plugin und die npm-Installation. Alle Details stehen in [SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends).

- **Installation:** npm, oder für das Plugin Claude Code, holt das Paket `repomagpie` aus der npm-Registry. Es hat keine Installationsskripte und keine Laufzeitabhängigkeiten.
- **Der Hook** läuft vor jedem Shell-Befehl, den dein Agent ausführt (in Claude Code die Tools `Bash`, `PowerShell` und `Monitor`). Node startet `repomagpie hook`, das den Befehl liest; wenn der Befehl Pakete installiert, liest der Hook deine Journals und antwortet mit deiner Notiz oder mit nichts. Er führt den Befehl nie aus, genehmigt ihn nie und nutzt nie das Netzwerk. Die Hooks von Codex CLI, Cursor und Copilot CLI führen einen Eintrag für Wiederholungen im Ordner `.cache/` deines Journals.
- **Der MCP-Server** läuft, solange dein Agent offen ist. Der Agent startet ihn und spricht über stdin und stdout mit ihm: kein Port, keine Netzwerkanfragen. Seine Tools lesen deine Journals; das Tool `note` schreibt dein Verdict, nur wenn du es einschaltest.
- **Befehle, die du ausführst:**
  - Die API von GitHub (`api.github.com`), mit lesenden GET-Anfragen: wenn du `repomagpie note`, `import` oder der Seite Add der App ein GitHub-Repository gibst, wenn du mit `repomagpie discover` oder der Seite Discover der App suchst, und wenn du deine Sterne importierst (`repomagpie import --stars` oder die Seite Import der App). Sie senden den Namen dieses Repositorys, deine Suche oder den Login, dessen Sterne du liest, und dein GitHub-Token, falls es eins gibt, nie deine Notizen.
  - Der Hugging Face Hub (`huggingface.co`), mit lesenden GET-Anfragen: wenn du `repomagpie note`, `import` oder der Seite Add der App ein Modell oder einen Datensatz von Hugging Face gibst. Sie senden dessen Namen und `HF_TOKEN`, falls du es gesetzt hast, nie deine Notizen. Der Hook kontaktiert ihn nie.
  - `gh auth token`, einmal, wenn einer davon oder `doctor` ein Token braucht und weder `GITHUB_TOKEN` noch `GH_TOKEN` gesetzt ist.
  - `repomagpie setup` führt die eigenen Befehle deiner Agents aus (`claude`, `codex`, `gemini`, `code`), um seine Einträge hinzuzufügen oder zu entfernen, nach deinem Ja. `setup` und `doctor` führen `claude --version` aus.
  - `repomagpie ui` lauscht nur auf `127.0.0.1` und öffnet deinen Browser. Seine Ansicht Project führt dein lokales `git` in dem Repository aus, das sie zeigt, ohne Fetch.
- **Nie:** Telemetrie, ein eigenes Modell oder ein eigener API-Schlüssel, deine Notizen senden, ein Paket installieren oder einen Befehl ausführen, der in einer Notiz steht.

## Teile Notizen mit deinem Team

Ein Projekt-Journal ist ein Ordner `.magpie/` im Repository, der mit dem Code committet wird. Der Hook von RepoMagpie und `recall` lesen ihn für jeden, der mitarbeitet, neben dem eigenen Journal jeder Person. Widersprechen sich eine Projekt-Notiz und eine persönliche Notiz, gilt die Projekt-Notiz.

```sh
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --to project
git add .magpie && git commit -m "Add our note on pdfkit"
```

Oder kopier eine deiner eigenen Notizen dorthin: `repomagpie adopt pdfkit`. Wenn der Agent einer Kollegin oder eines Kollegen `npm install pdfkit` ausführen will, fragt der Hook zuerst nach, und auch ihre `search` und `suggest` finden die Notiz. Wer das Repository lesen kann, kann auch seine Notizen lesen. Der Rest steht in [Arbeiten im Team](../teams.md) (auf Englisch): Regeln in Pull Requests prüfen, und was bei einem Widerspruch passiert.

### Eine Prüfung in der CI

`repomagpie check` schlägt fehl, wenn die Manifeste ein Paket hinzufügen, das das Projekt-Journal zu meiden sagt. Es braucht keinen Agent, also findet es auch ein Paket, das jemand im Team von Hand hinzugefügt hat. In einem Pull Request prüft `--base origin/main` nur die Pakete, die der Branch hinzufügt.

```text
$ repomagpie check
pdfkit in package.json: the project journal says to avoid it. Verdict: "avoid: async streams painful; use puppeteer"
1 package the project journal says to avoid, of 3 in the manifests.
```

Hier endet es mit dem Exit-Code 1. [Arbeiten im Team](../teams.md#the-github-actions-workflow) hat einen Workflow für GitHub Actions zum Einfügen.

### Blockiermodus

Standardmäßig fragt der Hook, bevor ein Agent ein Paket installiert, das das Projekt-Journal zu meiden sagt. Mit Blockiermodus (block mode) stoppt er die Installation stattdessen:

```text
$ repomagpie init --block-mode on
Block mode is on for this project: the hook stops an agent's install of a package the project journal says to avoid, instead of asking.
Commit .magpie/settings.json so it applies to your team.
```

Nur die Notizen zum Meiden im Projekt-Journal stoppen eine Installation; deine persönlichen fragen weiter. Um bewusst weiterzumachen, führ die Installation selbst im Terminal aus, oder ändere die Notiz in einem Pull Request. Die Ansicht Project der App hat denselben Schalter.

### Projekt wechseln in der App

In `repomagpie ui` nennt die Ansicht Project das Repository und sagt, ob seine geteilten Notizen committet und gepusht sind. **Switch project** listet die Repositorys, die du zuletzt genutzt hast, und öffnet einen anderen Ordner. Agents und Hooks folgen dem Wechsel nicht: Sie nutzen den Ordner, in dem sie laufen.

![Die Ansicht Project in repomagpie ui: acme/checkout auf github.com, mit geöffnetem Menü Switch project: acme/checkout, das aktuelle, und acme/storefront unter Recent projects, und ein Feld, um einen Ordner zu öffnen; darunter "Shared notes are committed." und der Schalter Block mode, dann die drei Notizen des Projekt-Journals; zod ist geöffnet und sagt, dass dein persönliches Journal auch eine Notiz dazu hat](../assets/screen-project.png)

## Wie es sich unterscheidet

| Tool | Was es weiß | Wann du es siehst |
|---|---|---|
| Stern-Manager wie [Starcat](https://github.com/starcat-app/Starcat) und [GithubStarsManager](https://github.com/AmintaCCCP/GithubStarsManager) | Die Repositorys, denen du einen Stern gegeben hast, mit Tags und Notizen | Wenn du sie später durchsuchst |
| Supply-Chain-Scanner wie [Socket Firewall Free](https://github.com/SocketDev/sfw-free) | Malware, Schwachstellen und Beliebtheit, aus globalen Daten | Vor einer Installation |
| RepoMagpie | Deine Urteile und die deines Teams | Vor einer Installation, bei der Suche und wenn du ein Projekt beginnst |

Eine Zeile wie "avoid pdfkit" in `CLAUDE.md` gilt für ein Projekt. Eine RepoMagpie-Notiz gilt für alle Projekte, taucht in der Suche auf, und der Hook prüft sie bei jeder Installation. Es ist kein Sitzungs- oder Gesprächsgedächtnis: Es merkt sich deine Entscheidungen über Tools, die du selbst aufschreibst. Eine Sternliste oder eine Awesome-Liste enthält keine Meinung, die dein Agent nutzen kann; eine Notiz schon. RepoMagpie ist kein Scanner: Es behauptet nie, Malware oder Schwachstellen zu erkennen, also lass einen daneben laufen ([Vision](../vision.md#non-goals)).

## FAQ

<details>
<summary><strong>Schickt RepoMagpie meine Notizen irgendwohin?</strong></summary>

Nein. Deine Journals sind Markdown-Dateien auf deinem Rechner, und es gibt keine Telemetrie. Die einzigen Netzwerkanfragen sind lesende Aufrufe der GitHub-API, wenn du eine Notiz aus einem GitHub-Repository hinzufügst, mit `discover` suchst oder deine Sterne importierst: Sie senden den Namen dieses Repositorys, deine Suche oder den Login, dessen Sterne du liest, und dein GitHub-Token, falls es eins gibt (`GITHUB_TOKEN`, `GH_TOKEN` oder die Anmeldung der GitHub CLI), nie deine Notizen. Und an den Hugging Face Hub, wenn du eine Notiz zu einem Modell oder Datensatz hinzufügst: dessen Namen und `HF_TOKEN`, falls du es gesetzt hast. `repomagpie ui` lauscht nur auf `127.0.0.1`. Der Modellanbieter deines Agents sieht die Notizen, die dein Agent liest. Siehe [SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends).

</details>

<details>
<summary><strong>Nutzt RepoMagpie KI?</strong></summary>

Kein eigenes Modell: Seine Befehle vergleichen Namen und Wörter und rufen kein Modell auf. Die KI ist der Coding-Agent, den du schon nutzt; er liest und speichert deine Notizen über den Skill und die MCP-Tools. Der Skill sagt ihm, nie dein Verdict für dich zu schreiben, nie eine Notiz zu löschen, die du nicht genannt hast, und nie ein Paket, das du als zu meiden notiert hast, zu installieren, ohne dich zu fragen; Letzteres prüft auch ein Hook.

</details>

<details>
<summary><strong>Blockiert der Hook Installationen?</strong></summary>

Er genehmigt nie eine. Wenn eine Notiz sagt, das Paket zu meiden, fragt dich der Hook oder stoppt den ersten Versuch, damit dein Agent dich fragt ([die Tabelle](#was-jeder-agent-bekommt)); nach einem Stopp geht dieselbe Installation 10 Minuten lang durch. Ein Projekt kann den [Blockiermodus](#blockiermodus) einschalten: Dann stoppt der Hook jede Installation durch einen Agent, wenn das Projekt-Journal sagt, das Paket zu meiden, und wenn du es willst, führst du die Installation selbst aus. Jede andere Notiz oder ein Fehler in RepoMagpie stoppt nie eine Installation. Siehe den [Hook-Vertrag](../spec.md#6-hook-contract).

</details>

<details>
<summary><strong>Hält mein Agent meine GitHub-Sterne für Empfehlungen?</strong></summary>

Nein. Ein Stern ist ein Lesezeichen, keine Entscheidung. `repomagpie import --stars` zeigt, was es importieren würde, bevor es etwas schreibt, und legt jedes markierte Repository ohne Verdict in deine inbox. Bis du eins schreibst, antworten recall und die Installations-Hooks nie aus dieser Notiz, und `catalog` lässt sie weg; `search` und `suggest` listen sie zuletzt, markiert mit "starred on GitHub, not reviewed". Die App führt diese Notizen im Tab Starred der Inbox. Siehe [Entscheidung 0068](../decisions/0068-import-github-stars-into-the-inbox.md).

</details>

<details>
<summary><strong>Wie entferne ich es?</strong></summary>

Führ `repomagpie setup --remove` aus. Es entfernt nur die eigenen MCP-Einträge, Hooks und Skill-Ordner von RepoMagpie, spielt nie eine Sicherung über deine späteren Änderungen zurück und lässt deine Journals und die Sicherungen von `setup` stehen. Mit `--agents` bleibt der gemeinsame Skill-Ordner, solange ein anderer Agent ihn noch liest. Danach löscht `repomagpie setup --delete-backups` die Sicherungen nach einer Rückfrage, und `npm uninstall -g repomagpie` entfernt den Befehl. Das Plugin für Claude Code: `/plugin uninstall repomagpie@repomagpie`.

</details>

<details>
<summary><strong>Kann sich ein Team damit auf Regeln einigen?</strong></summary>

Ja. Das Projekt-Journal, `.magpie/` im Repository, wird mit dem Code committet, und der Agent jeder Person im Team liest es nach `git pull`. Widersprechen sich eine Projekt-Notiz und eine persönliche Notiz, gilt die Projekt-Notiz. Prüft Regeländerungen in Pull Requests und lasst Leads sie mit einer Zeile in `CODEOWNERS` freigeben. `repomagpie check` setzt die Notizen zum Meiden in der CI durch, und der [Blockiermodus](#blockiermodus) lässt den Hook stoppen statt fragen. Siehe [Arbeiten im Team](../teams.md) (auf Englisch).

</details>

<details>
<summary><strong>Wo sind meine Notizen, und kann ich sie von Hand bearbeiten?</strong></summary>

Jede Notiz ist eine Markdown-Datei mit YAML-Frontmatter, in `~/.magpie/notes/` oder im Ordner `.magpie/notes/` eines Projekts ([Notizschema](../note-schema.md)). Bearbeite sie in jedem Editor: RepoMagpie liest von Hand geschriebene Notizen auch, wenn Felder oder Abschnitte fehlen, und schreibt deine Abschnitte nie um. Setz `MAGPIE_HOME` oder gib `--home` an, um dein Journal woanders zu speichern. `repomagpie delete` verschiebt eine Notiz in den Ordner `.trash/` des Journals.

</details>

## Dokumentation

- [Spec](../spec.md): jeder Befehl, jedes Flag und jedes `--json`-Dokument (`repomagpie --help` listet die Befehle)
- [Agents](../agents.md): was jeder Coding-Agent unterstützt, und [Einrichtung von Hand](../setup-by-hand.md)
- [Arbeiten im Team](../teams.md): das Projekt-Journal, die Prüfung in der CI und der Blockiermodus
- [Notizschema](../note-schema.md): das Format einer Notiz
- [Die lokale App](../ui.md): Bildschirme, API und Sicherheitsregeln
- [RepoMagpie eine Woche lang testen](../../TESTING.md): die Schritte für eine Woche mit RepoMagpie und wie du Feedback schickst
- [Vision](../vision.md), [Mitbewerber](../competitors.md) und [Entscheidungen](../decisions/)

## Mitwirken

Fehlerberichte, Ideen und Pull Requests sind willkommen. [CONTRIBUTING.md](../../CONTRIBUTING.md) beschreibt die Einrichtung in fünf Minuten, die Tests, die du ausführst, und wie du ein Issue übernimmst: Such nach [`good first issue`](https://github.com/Varshavia/RepoMagpie/labels/good%20first%20issue). Alle halten sich an den [Verhaltenskodex](../../CODE_OF_CONDUCT.md). Um eine Schwachstelle zu melden, siehe [SECURITY.md](../../SECURITY.md).

## Lizenz

[MIT](../../LICENSE) © 2026 Yusuf Suat Babacan
