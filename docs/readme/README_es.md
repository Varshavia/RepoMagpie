<div align="center">

[English](../../README.md) · [Türkçe](README_tr.md) · [Deutsch](README_de.md) · Español · [简体中文](README_zh-CN.md) · [日本語](README_ja.md)

_Esta es una traducción del README en inglés y puede ir por detrás de él; el README en inglés es el que manda. Traducida del README en inglés del 2026-12-02._

<img src="../assets/logo.svg" width="96" height="96" alt="Logo de RepoMagpie: una urraca de perfil">

# RepoMagpie

### Tu agente de programación recuerda los repos que has probado y lo que pensaste de ellos.

**RepoMagpie es tu diario personal de los repos y herramientas de código abierto que has probado (bibliotecas, CLI, servidores MCP, skills de agentes), con tu propio veredicto sobre cada uno. Tu agente de programación lo consulta antes de elegir una herramienta: te sugiere lo que te funcionó y se detiene ante lo que descartaste.**

[![Versión en npm](https://img.shields.io/npm/v/repomagpie?style=flat-square&logo=npm&color=cb3837)](https://www.npmjs.com/package/repomagpie)
[![Servidor MCP](https://img.shields.io/badge/MCP-server-5c4ee5?style=flat-square&logo=modelcontextprotocol&logoColor=white)](../spec.md#repomagpie-mcp)
[![Node.js 22.12 o posterior](https://img.shields.io/badge/Node.js-22.12%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#qué-recibe-cada-agente)
[![Estado de CI](https://img.shields.io/github/actions/workflow/status/Varshavia/RepoMagpie/ci.yml?branch=main&style=flat-square&label=CI&logo=githubactions&logoColor=white)](https://github.com/Varshavia/RepoMagpie/actions/workflows/ci.yml?query=branch%3Amain)
[![Licencia MIT](https://img.shields.io/badge/licence-MIT-f4c430?style=flat-square)](../../LICENSE)

[Instalación](#instalación) · [Cómo funciona](#cómo-funciona) · [Qué recibe cada agente](#qué-recibe-cada-agente) · [Equipos](#comparte-notas-con-tu-equipo) · [Preguntas frecuentes](#preguntas-frecuentes) · [Documentación](#documentación)

</div>

Hace meses probaste pdfkit y lo dejaste. Hoy tu agente está a punto de instalarlo otra vez. En Claude Code, el hook de RepoMagpie pone tu propia nota en la petición de permiso:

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

Las líneas `…` son las de Claude Code, que aquí se omiten. Tu agente recibe la misma nota, con la indicación de ofrecerte puppeteer en su lugar.

Funciona en [siete agentes de programación](#qué-recibe-cada-agente), entre ellos Claude Code, Codex CLI, Cursor y Gemini CLI. Todo se queda en local: archivos Markdown simples en tu equipo, sin cuenta y sin servidor en la nube. Para equipos, las mismas notas pueden vivir en el repositorio y compartirse con git ([más abajo](#comparte-notas-con-tu-equipo)).

**Estado:** estable y en desarrollo activo. El [registro de cambios](../../CHANGELOG.md) lista cada versión; la [hoja de ruta](../roadmap.md) muestra lo que viene después.

## Instalación

**En Claude Code**, el plugin instala el skill, el servidor MCP y el hook en un solo paso. Primero añade el marketplace:

```text
/plugin marketplace add Varshavia/RepoMagpie
```

Después instala el plugin:

```text
/plugin install repomagpie@repomagpie
```

**En cualquier agente**, instala el comando `repomagpie` y configúralo en tus agentes de programación:

```bash
npm install -g repomagpie
repomagpie setup
```

`setup` muestra qué archivos va a cambiar, pregunta primero y hace una copia de seguridad de cada archivo que edita; `repomagpie setup --dry-run` solo muestra el plan ([agentes](../agents.md)). Después, `repomagpie doctor` muestra qué está conectado en cada agente. También lista las copias de seguridad de `setup`, que pueden contener secretos de tus agentes ([SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends)); `repomagpie setup --delete-backups` las borra.

Los dos necesitan Node.js 22.12 o posterior. El plugin no añade el comando `repomagpie`: para `repomagpie note`, `ui` y el resto, instala también el paquete de npm, y deja configurado solo uno de los dos en Claude Code ([el plugin](#el-plugin-de-claude-code)).

> [!IMPORTANT]
> RepoMagpie solo viene de [este repositorio](https://github.com/Varshavia/RepoMagpie) (que también es el marketplace del plugin de Claude Code), del paquete de npm [`repomagpie`](https://www.npmjs.com/package/repomagpie) y del skill de agente en [skills.sh](https://skills.sh/varshavia/repomagpie). No hay instaladores, ni `.exe` ni otras descargas, ni otros paquetes ni otro sitio web: cualquier otra cosa que se llame RepoMagpie no es nuestra ([SECURITY.md](../../SECURITY.md#official-channels)).

## Cómo funciona

Tres partes: tú anotas, tu agente consulta y tú descubres qué probar después.

### Recordar

Escribe tu veredicto, con tus propias palabras, sobre cada repo y herramienta que pruebes: cuándo usarlo, cuándo evitarlo y qué usar en su lugar. Cada nota es un archivo Markdown que te pertenece.

```bash
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --type npm --alternative puppeteer
repomagpie note https://github.com/microsoft/playwright-cli "use for agent browser tests" --use-when "an agent checks a web UI"
```

Una URL de GitHub también trae la licencia, los topics y los skills de agente del repositorio, y `--use-when` te permite encontrar la nota más tarde por lo que necesitas. Sin token, GitHub permite 60 solicitudes por hora. Para subir el límite, inicia sesión con GitHub CLI (`gh auth login`): RepoMagpie usa esa sesión. O define `GITHUB_TOKEN` o `GH_TOKEN`. Un modelo o un dataset de Hugging Face también sirve: `repomagpie note https://huggingface.co/openai-community/gpt2` trae su ficha, su licencia, su tarea, sus descargas y sus likes, y el hook revisa `hf download` como una instalación. Uno con acceso restringido (gated) necesita `HF_TOKEN`. Tu agente también ofrece, una vez al final de una tarea, guardar una decisión con tu motivo.

¿Ya tienes repos marcados con estrella en GitHub? `repomagpie import --stars` muestra lo que importaría antes de escribir nada:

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

Cada estrella llega a tu inbox sin Verdict. Hasta que escribas uno, es un marcador: recall y el hook nunca responden desde ella. En `repomagpie ui`, revisa el inbox: escribe el Verdict, elige el tipo, los dominios, las etiquetas y la valoración, y pulsa Ctrl+Enter.

![La revisión del inbox en repomagpie ui: sobre la lista, la pestaña Inbox con cuatro notas y la pestaña Starred con tres; se está escribiendo el Verdict de Understand-Anything, con ai y tooling marcados como dominios sugeridos, y etiquetas para elegir debajo](../assets/screen-inbox-review.png)

### Consultar

![Cómo funciona RepoMagpie: tu agente está a punto de ejecutar npm install pdfkit; el skill o la herramienta MCP recall lo comprueba primero, y el hook comprueba el comando de instalación como respaldo; ambos leen tu diario personal en ~/.magpie y el diario del proyecto en .magpie/; tu Verdict, "avoid: async streams painful; use puppeteer", vuelve, y tu agente te pregunta antes de instalar.](../assets/how-it-works.svg)

Antes de que tu agente elija una herramienta, el skill le dice que consulte tus diarios: `search` o `suggest` mientras elige, y `recall` antes de una instalación, como herramientas MCP o comandos `repomagpie`. Se sugiere lo que te funcionó; cuando una nota dice que evites el paquete, tu agente te la muestra y te pregunta primero. El hook comprueba el propio comando de instalación, por si el agente se salta ese paso. Los mismos comandos funcionan en tu terminal:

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

Pregúntale a tu agente:

- **¿Qué tengo para pruebas en el navegador?** Tu agente busca en tus diarios y responde con las notas que encuentra, con el Verdict primero.
- **¿Cómo debería funcionar la seguridad de la base de datos en este proyecto?** Tu agente responde con tus notas de los dominios security y database que encajan con el proyecto, y dice por qué.
- **Instala pdfkit.** Tu agente lo consulta primero, te muestra tu nota de evitarlo con sus alternativas y te pregunta antes de instalar nada.
- **¿Cuáles de mis herramientas encajan con este proyecto?** `suggest` lee los manifiestos y el README del proyecto; tu agente elige las notas que encajan y nombra cualquier dependencia en uso que anotaste para evitar.

No hay ningún modelo adicional, ni clave de API, ni telemetría. RepoMagpie funciona tan bien como tu agente sigue el skill; sin hook, eso incluye la comprobación antes de una instalación.

![Search en repomagpie ui: escrito "browser testing", y las notas que coinciden listadas con sus Verdicts y las palabras que coincidieron; microsoft/playwright está abierta junto a la lista, con su Verdict "default for end-to-end tests of web apps"](../assets/screen-search.png)

### Descubrir

Encuentra repos nuevos en GitHub por palabras, tema y tipo, y añádelos a tu diario con tu opinión: `repomagpie discover`, o la página Discover de la aplicación. Cada resultado dice por qué está ahí, y si alguno de tus diarios ya tiene una nota sobre él.

### La aplicación local

`repomagpie ui` abre tus diarios en el navegador, solo en `127.0.0.1`. Search (Buscar) lista tus notas antes de que escribas, e Import (Importar) acepta una lista que pegues o tus estrellas de GitHub.

Check a package (Comprobar un paquete): lo que dicen tus diarios antes de una instalación y lo que hace el hook en cada agente.

![Check a package en repomagpie ui: la nota de evitar pdfkit dice que el hook pregunta primero o detiene el primer intento, según el agente; left-pad no tiene nota, así que el hook no dice nada](../assets/screen-check-package.png)

Suggest for this project (Sugerencias para este proyecto): las notas que encajan y por qué cada una es candidata.

![Suggest en repomagpie ui: microsoft/playwright primero, encontrado por la dependencia @playwright/test; pdfkit al final, en uso y con una nota de evitarlo, con pdf-lib y puppeteer en su lugar](../assets/screen-suggest.png)

Mira un diario como un grafo: las notas, sus etiquetas, `[[links]]` y alternativas, coloreadas por dominio si quieres. Haz clic en una nota para leerla y editarla junto al grafo.

![La página del grafo en repomagpie ui, coloreada por dominio: 42 notas, 13 etiquetas y 75 conexiones; las más conectadas, como #self-hosting, #ai-agents y #frontend, listadas al lado](../assets/screen-graph.png)

## Qué recibe cada agente

Lo que `repomagpie setup` configura en cada agente, en Linux, Windows o macOS con Node.js 22.12 o posterior ([agentes](../agents.md)):

| Agente | MCP | Skill | Hook | Cuando una nota dice que evites un paquete |
|---|---|---|---|---|
| Claude Code | sí | sí | sí | el hook te pregunta |
| Codex CLI | sí | sí | sí | el hook detiene el primer intento; tu agente te pregunta |
| Cursor | sí | sí | sí | el hook detiene el primer intento; tu agente te pregunta |
| Gemini CLI | sí | sí | sí | el hook te pregunta |
| VS Code (GitHub Copilot) | sí | sí | no | sin hook; el servidor MCP y el skill lo comprueban |
| Antigravity CLI | sí | sí | sí | el hook te pregunta |
| Copilot CLI | sí | sí | sí | el hook detiene el primer intento; tu agente te pregunta |

Con el [modo de bloqueo](#modo-de-bloqueo) de un proyecto activado, cada agente con hook detiene siempre la instalación de un paquete que el diario del proyecto dice evitar. En Claude Code, [el plugin](#el-plugin-de-claude-code) te da el mismo servidor MCP, skill y hook sin `setup`; su herramienta de notas (note tool) está desactivada hasta que la actives. Codex CLI ejecuta un hook nuevo solo después de que confíes en él en `/hooks`. Otros agentes con MCP o [Agent Skills](https://agentskills.io) pueden usar el servidor o el skill: consulta [la configuración a mano](../setup-by-hand.md). El paquete no tiene dependencias en tiempo de ejecución, y las rutas con letras fuera de ASCII funcionan.

## El plugin de Claude Code

En Claude Code, el plugin instala el skill, el servidor MCP y el hook en un solo paso, sin `repomagpie setup` ([instalación](#instalación)). Desde una terminal: `claude plugin marketplace add Varshavia/RepoMagpie` y después `claude plugin install repomagpie@repomagpie`. Claude Code descarga el paquete `repomagpie` de npm, en la versión que indica el marketplace de este repositorio.

- **Necesita Node.js 22.12 o posterior en el `PATH`.** El plugin inicia `node` por su nombre, para el hook y para el servidor MCP. Ejecuta `node --version` donde inicias Claude Code.
- **La herramienta de notas está desactivada por defecto.** El plugin lee tus notas, pero Claude no puede guardar un Verdict hasta que actives **Note tool** en `/config` (la fila del plugin, "Note tool · repomagpie") y reinicies Claude Code. Entonces Claude guarda solo tus palabras, nunca reemplaza un Verdict y no pregunta antes de cada guardado ([decisión 0065](../decisions/0065-the-plugin-note-tool-off-by-default.md)).
- **Lee el mismo diario que el comando:** `~/.magpie`, o la carpeta que indique `MAGPIE_HOME` cuando se inicia Claude Code.
- **No añade el comando `repomagpie`.** Para `repomagpie note`, `ui`, `discover`, `doctor` y tus otros agentes, instala también el paquete de npm (`npm install -g repomagpie`). Entonces `repomagpie setup` se salta Claude Code mientras el plugin esté activado, y `repomagpie doctor` informa del plugin.
- **¿Ya lo configuraste con `setup`?** Quédate con uno de los dos: `repomagpie setup --remove --agents claude-code` quita las entradas de setup para Claude Code. Hasta entonces, `doctor` avisa, y una instalación que evitas sigue recibiendo una sola pregunta.
- **Para actualizarlo:** `claude plugin marketplace update repomagpie` y después `claude plugin update repomagpie@repomagpie`. Claude Code no actualiza este marketplace por sí solo, a menos que actives su actualización automática (`/plugin`, Marketplaces).
- **Para quitarlo:** `/plugin uninstall repomagpie@repomagpie`. Claude Code puede conservar la carpeta del plugin en su caché; `repomagpie doctor` la llama copia en caché (cached copy).

## Qué ejecuta, envía y descarga RepoMagpie

Lo mismo para el plugin que para la instalación con npm. [SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends) tiene todos los detalles.

- **Instalación:** npm, o Claude Code en el caso del plugin, descarga el paquete `repomagpie` del registro de npm. No tiene scripts de instalación ni dependencias en tiempo de ejecución.
- **El hook** se ejecuta antes de cada comando de shell que ejecuta tu agente (en Claude Code, las herramientas `Bash`, `PowerShell` y `Monitor`). Node inicia `repomagpie hook`, que lee el comando; cuando el comando instala paquetes, el hook lee tus diarios y responde con tu nota, o con nada. Nunca ejecuta el comando, nunca lo aprueba y nunca usa la red. Los hooks de Codex CLI, Cursor y Copilot CLI guardan un registro de reintentos en la carpeta `.cache/` de tu diario.
- **El servidor MCP** se ejecuta mientras tu agente está abierto. El agente lo inicia y habla con él por stdin y stdout: sin puerto ni solicitudes de red. Sus herramientas leen tus diarios; la herramienta `note`, solo cuando la activas, escribe tu Verdict.
- **Comandos que ejecutas:**
  - La API de GitHub (`api.github.com`), con solicitudes GET de solo lectura: cuando das un repositorio de GitHub a `repomagpie note`, a `import` o a la página Add de la aplicación, cuando buscas con `repomagpie discover` o con la página Discover de la aplicación, y cuando importas tus estrellas (`repomagpie import --stars` o la página Import de la aplicación). Envían el nombre de ese repositorio, tu búsqueda o el usuario cuyas estrellas lees, y tu token de GitHub si lo hay, nunca tus notas.
  - El Hub de Hugging Face (`huggingface.co`), con solicitudes GET de solo lectura: cuando das un modelo o un dataset de Hugging Face a `repomagpie note`, a `import` o a la página Add de la aplicación. Envían su nombre, y `HF_TOKEN` si lo defines, nunca tus notas. El hook nunca lo contacta.
  - `gh auth token`, una vez, cuando uno de ellos, o `doctor`, necesita un token y no está definido ni `GITHUB_TOKEN` ni `GH_TOKEN`.
  - `repomagpie setup` ejecuta los comandos propios de tus agentes (`claude`, `codex`, `gemini`, `code`) para añadir o quitar sus entradas, después de tu sí. `setup` y `doctor` ejecutan `claude --version`.
  - `repomagpie ui` escucha solo en `127.0.0.1` y abre tu navegador. Su vista Project ejecuta tu `git` local en el repositorio que muestra, sin fetch.
- **Nunca:** telemetría, un modelo o una clave de API propios, enviar tus notas, instalar un paquete ni ejecutar un comando encontrado en una nota.

## Comparte notas con tu equipo

Un diario del proyecto es una carpeta `.magpie/` en el repositorio, que se hace commit junto con el código. El hook de RepoMagpie y `recall` la leen para cada colaborador, junto al diario propio de cada persona. Cuando una nota del proyecto y una nota personal no coinciden, manda la del proyecto.

```sh
repomagpie note pdfkit "avoid: async streams painful; use puppeteer" --to project
git add .magpie && git commit -m "Add our note on pdfkit"
```

O copia ahí una de tus notas: `repomagpie adopt pdfkit`. Cuando el agente de un compañero está a punto de ejecutar `npm install pdfkit`, el hook le pregunta primero, y su `search` y su `suggest` también encuentran la nota. Cualquiera que pueda leer el repositorio puede leer sus notas. [Trabajar en equipo](../teams.md) (en inglés) tiene el resto: revisar las reglas en pull requests y qué pasa cuando hay un conflicto.

### Una comprobación en CI

`repomagpie check` falla cuando los manifiestos añaden un paquete que el diario del proyecto dice evitar. No necesita ningún agente, así que también detecta un paquete que alguien del equipo añadió a mano. En un pull request, `--base origin/main` comprueba solo los paquetes que añade la rama.

```text
$ repomagpie check
pdfkit in package.json: the project journal says to avoid it. Verdict: "avoid: async streams painful; use puppeteer"
1 package the project journal says to avoid, of 3 in the manifests.
```

Aquí termina con el código de salida 1. [Trabajar en equipo](../teams.md#the-github-actions-workflow) tiene un workflow de GitHub Actions para pegar.

### Modo de bloqueo

Por defecto, el hook pregunta antes de que un agente instale un paquete que el diario del proyecto dice evitar. Con el modo de bloqueo (block mode) activado, detiene la instalación:

```text
$ repomagpie init --block-mode on
Block mode is on for this project: the hook stops an agent's install of a package the project journal says to avoid, instead of asking.
Commit .magpie/settings.json so it applies to your team.
```

Solo las notas de evitar del diario del proyecto detienen una instalación; las tuyas personales siguen preguntando. Para seguir adelante a propósito, ejecuta tú la instalación en una terminal, o cambia la nota en un pull request. La vista Project de la aplicación tiene el mismo interruptor.

### Cambiar de proyecto en la aplicación

En `repomagpie ui`, la vista Project nombra el repositorio y dice si sus notas compartidas tienen commit y push. **Switch project** lista los repositorios que usaste hace poco y abre otra carpeta. Los agentes y los hooks no siguen el cambio: usan la carpeta en la que se ejecutan.

![La vista Project en repomagpie ui: acme/checkout en github.com, con el menú Switch project abierto: acme/checkout, el actual, y acme/storefront en Recent projects, y un campo para abrir una carpeta; debajo, "Shared notes are committed." y el interruptor Block mode, y después las tres notas del diario del proyecto; zod está abierta y dice que tu diario personal también tiene una nota sobre ella](../assets/screen-project.png)

## En qué se diferencia

| Herramienta | Qué sabe | Cuándo la ves |
|---|---|---|
| Gestores de estrellas, como [Starcat](https://github.com/starcat-app/Starcat) y [GithubStarsManager](https://github.com/AmintaCCCP/GithubStarsManager) | Los repositorios a los que diste estrella, con etiquetas y notas | Cuando los buscas más tarde |
| Escáneres de la cadena de suministro, como [Socket Firewall Free](https://github.com/SocketDev/sfw-free) | Malware, vulnerabilidades y popularidad, a partir de datos globales | Antes de una instalación |
| RepoMagpie | Tus veredictos y los de tu equipo | Antes de una instalación, cuando buscas y cuando empiezas un proyecto |

Una línea como "avoid pdfkit" en `CLAUDE.md` cubre un proyecto. Una nota de RepoMagpie sirve en todos los proyectos, aparece en las búsquedas y el hook la comprueba en cada instalación. No es memoria de sesión ni de conversación: recuerda tus decisiones sobre herramientas, que escribes tú. Una lista de estrellas o una lista awesome no contiene ninguna opinión que tu agente pueda usar; una nota sí. RepoMagpie no es un escáner: nunca afirma detectar malware ni vulnerabilidades, así que ejecuta uno junto a él ([visión](../vision.md#non-goals)).

## Preguntas frecuentes

<details>
<summary><strong>¿RepoMagpie envía mis notas a algún sitio?</strong></summary>

No. Tus diarios son archivos Markdown en tu equipo, y no hay telemetría. Las únicas solicitudes de red son llamadas de solo lectura a la API de GitHub, cuando añades una nota desde un repositorio de GitHub, buscas con `discover` o importas tus estrellas: envían el nombre de ese repositorio, tu búsqueda o el usuario cuyas estrellas lees, y tu token de GitHub si lo hay (`GITHUB_TOKEN`, `GH_TOKEN` o la sesión de GitHub CLI), nunca tus notas. Y al Hub de Hugging Face, cuando añades una nota sobre un modelo o un dataset: su nombre, y `HF_TOKEN` si lo defines. `repomagpie ui` escucha solo en `127.0.0.1`. El proveedor del modelo de tu agente ve las notas que lee tu agente. Consulta [SECURITY.md](../../SECURITY.md#what-repomagpie-reads-writes-and-sends).

</details>

<details>
<summary><strong>¿RepoMagpie usa IA?</strong></summary>

No tiene un modelo propio: sus comandos comparan nombres y palabras, y no llaman a ningún modelo. La IA es el agente de programación que ya usas, que lee y guarda tus notas mediante el skill y las herramientas MCP. El skill le dice que nunca escriba tu Verdict por ti, que nunca borre una nota que no hayas nombrado y que nunca instale un paquete que anotaste para evitar sin preguntarte; un hook comprueba también esto último.

</details>

<details>
<summary><strong>¿El hook bloquea instalaciones?</strong></summary>

Nunca aprueba ninguna. Cuando una nota dice que evites el paquete, el hook te pregunta, o detiene el primer intento para que tu agente te pregunte ([la tabla](#qué-recibe-cada-agente)); después de una detención, la misma instalación pasa durante 10 minutos. Un proyecto puede activar el [modo de bloqueo](#modo-de-bloqueo): entonces el hook detiene cada instalación hecha por un agente de un paquete que el diario del proyecto dice evitar, y si lo quieres, ejecutas tú la instalación. Ninguna otra nota, ni un error en RepoMagpie, detiene nunca una instalación. Consulta el [contrato del hook](../spec.md#6-hook-contract).

</details>

<details>
<summary><strong>¿Mi agente tomará mis estrellas de GitHub como consejos?</strong></summary>

No. Una estrella es un marcador, no una decisión. `repomagpie import --stars` muestra lo que importaría antes de escribir nada, y pone cada repositorio marcado en tu inbox sin Verdict. Hasta que escribas uno, recall y los hooks de instalación nunca responden desde esa nota, y `catalog` la deja fuera; `search` y `suggest` la listan al final, marcada "starred on GitHub, not reviewed". La aplicación guarda estas notas en la pestaña Starred del Inbox. Consulta la [decisión 0068](../decisions/0068-import-github-stars-into-the-inbox.md).

</details>

<details>
<summary><strong>¿Cómo lo quito?</strong></summary>

Ejecuta `repomagpie setup --remove`. Solo quita las entradas MCP, los hooks y las carpetas de skills de RepoMagpie, nunca restaura una copia de seguridad encima de tus cambios posteriores, y deja tus diarios y las copias de seguridad de `setup`. Con `--agents`, la carpeta compartida del skill se queda mientras otro agente todavía la lea. Después, `repomagpie setup --delete-backups` borra las copias tras preguntarte, y `npm uninstall -g repomagpie` quita el comando. El plugin de Claude Code: `/plugin uninstall repomagpie@repomagpie`.

</details>

<details>
<summary><strong>¿Puede un equipo acordar reglas con él?</strong></summary>

Sí. El diario del proyecto, `.magpie/` en el repositorio, se hace commit junto con el código, y el agente de cada persona del equipo lo lee después de `git pull`. Cuando una nota del proyecto y una nota personal no coinciden, manda la del proyecto. Revisen los cambios de reglas en pull requests y dejen que los responsables los aprueben con una línea en `CODEOWNERS`. `repomagpie check` hace cumplir las notas de evitar en CI, y el [modo de bloqueo](#modo-de-bloqueo) hace que el hook detenga en lugar de preguntar. Consulta [trabajar en equipo](../teams.md) (en inglés).

</details>

<details>
<summary><strong>¿Dónde están mis notas y puedo editarlas a mano?</strong></summary>

Cada nota es un archivo Markdown con frontmatter YAML, en `~/.magpie/notes/` o en el `.magpie/notes/` de un proyecto ([esquema de notas](../note-schema.md)). Edítalas en cualquier editor: RepoMagpie lee las notas escritas a mano aunque les falten campos o secciones, y nunca reescribe tus secciones. Define `MAGPIE_HOME` o pasa `--home` para guardar tu diario en otro lugar. `repomagpie delete` mueve una nota a la carpeta `.trash/` del diario.

</details>

## Documentación

- [Spec](../spec.md): cada comando, cada flag y cada documento `--json` (`repomagpie --help` lista los comandos)
- [Agentes](../agents.md): lo que admite cada agente de programación, y [la configuración a mano](../setup-by-hand.md)
- [Trabajar en equipo](../teams.md): el diario del proyecto, la comprobación en CI y el modo de bloqueo
- [Esquema de notas](../note-schema.md): el formato de una nota
- [La aplicación local](../ui.md): pantallas, API y reglas de seguridad
- [Probar RepoMagpie durante una semana](../../TESTING.md): los pasos para una semana con RepoMagpie y cómo enviar comentarios
- [Visión](../vision.md), [competidores](../competitors.md) y [decisiones](../decisions/)

## Contribuir

Los informes de errores, las ideas y los pull requests son bienvenidos. [CONTRIBUTING.md](../../CONTRIBUTING.md) explica la configuración en cinco minutos, las pruebas que hay que ejecutar y cómo reservar un issue: busca [`good first issue`](https://github.com/Varshavia/RepoMagpie/labels/good%20first%20issue). Todo el mundo sigue el [código de conducta](../../CODE_OF_CONDUCT.md). Para informar de una vulnerabilidad, consulta [SECURITY.md](../../SECURITY.md).

## Licencia

[MIT](../../LICENSE) © 2026 Yusuf Suat Babacan
