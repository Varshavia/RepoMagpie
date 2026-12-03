# 0072 — Stars on your own repositories are left out

**Status:** accepted (2026-12-03, from the maintainer's brief for `fix/before-0.6.0` and the roadmap's follow-up to [0068](0068-import-github-stars-into-the-inbox.md)). Refines 0068's selection: what counts as a "new" star.

## Context
`repomagpie import --stars` and the app's "Import my GitHub stars" import every new star (0068). Many people star their own repositories. A star on your own repository isn't a tool you tried, so its note sits in the Starred tab as noise and never gets a Verdict.

## Decision
1. **Own means the login's.** A star is on your own repository when the repository's owner, as in `owner/repo`, is the signed-in GitHub user's login (ignoring case). An organisation you belong to is never "you": its repositories count as any other star. The help says so.
2. **Who is signed in:** with a token, one `GET /user` before the list. Without a token (`--user` alone), nothing counts as yours. When GitHub doesn't say (a failed request, no login in the answer), nothing counts as yours and a warning says so: "GitHub didn't say who you are (…), so your own repositories aren't left out."
3. **Left out by default,** like a star whose note is in the trash: not counted in `new`, not selected, never imported unless asked. A star you own that a journal already has stays "already in your journal".
4. **Said in the summary:** `4 new, 0 already in your journal, 2 of your own repositories left out (--include-own adds them).` When nothing else is new: `Only your own repositories are new. Nothing to import; --include-own adds them.`
5. **`--include-own` brings them in.** It's one option, named after `catalog --include-starred`. With it they count in `new`, and the summary says `6 new (2 of them your own repositories)`. The printed command keeps the flag.
6. **`--json`:** `own` counts the new stars on your own repositories, `filters.own` is `--include-own`, and each row has `own`.
7. **The app:** the summary line ends the same way (`, 2 of your own repositories left out.`). The rows sit under the table, apart, in "Your own repositories", unchecked: "2 of your own repositories left out: a star on your own repository isn't a tool you tried. Check one to import it anyway." The filters apply to them too, and a checked one is imported with the rest.

## Consequences
- One more request per run when a token is there: 51 requests for 5,000 stars instead of 50.
- Someone who imports with `--user <their login>` and no token gets their own repositories as before. With a token, `GET /user` names them, and `--user`'s login doesn't matter.
