# 0071 — Search counts the words a note matched

**Status:** accepted (2026-12-03, from the maintainer's brief for `fix/before-0.6.0`). Supersedes [0041](0041-structured-search.md)'s definition of L in item 3; 0041's formula, weights, domains, tags and aliases are unchanged.

## Context
The app's Search, `repomagpie search` and the MCP `search` tool rank by `L + 0.30 · D + 0.25 · T` (0041). L is MiniSearch's BM25 score, normalised over the hits. BM25 adds up each query word's score in each field, with the name boosted three times, and nothing in it counts how many of the query's words a note has.

So for "browser testing", `browser-use/browser-use` ranked first: "browser" is in its name, its PURL and its Verdict, which scores 9.3. Playwright and msw, with both words in their Verdicts, scored 3.6 and 3.7. A note that answers the whole question lost to one that repeats half of it.

## Decision
1. **L is the lexical score times the share of the query's words the note matched,** then normalised over the hits as before. A word counts when it, or the canonical tag of its alias, matched (MiniSearch's `queryTerms`: the query's own words, before prefix and fuzzy matching). A query of one word is unchanged.
2. **Common words weigh less in the share.** A word in half the journal's documents or fewer weighs 1. A more common word weighs its BM25 idf divided by ln 2 (the idf at half), so "a", "to" and "in" add little. A word's document frequency is the number of hits that matched it, so it costs one pass over the hits and reads nothing more.
3. **Words of ordinary rarity weigh the same.** BM25 has already weighed their rarity; weighing it again in the share reordered notes that each match one of two words, by which word was rarer.
4. **The share is linear.** It isn't squared, and the notes aren't sorted by the number of words first.

## Evidence
`npm run eval:retrieval`, held-out split (41 needs), before → after:

| Run | recall@5 | recall@10 | MRR |
|---|---|---|---|
| today (the need as the query) | 30 → 30 | 34 → 34 | 0.62 → 0.68 |
| aliases | 30 → 30 | 34 → 34 | 0.61 → 0.67 |
| structured (domains, tags, query) | 41 → 41 | 41 → 41 | 0.92 → 0.92 |
| structured, with one Use when item a note | 41 → 41 | 41 → 41 | 0.93 → 0.93 |

On the held-out split three needs rise from rank 2 to 1 and none falls. On the tuning split, two of the plain-need ranks fall: "my web pages load slowly" from 9 to out of the top 10, and "check my JavaScript functions" from 5 to 6. Two rise. The weights' grid still gives 0.919 for 0041's weights; 0.920 is now the best, so the weights stay.

What was tried and dropped, each against the same bar:
- **The plain share, linear:** browser-use still ranked first (9.3 × ½ is still above 3.6).
- **The plain share, squared:** held-out recall@5 fell to 29. "end-to-end tests in a real browser" went from rank 3 to 6, because "to", "in" and "a" counted as much as "browser".
- **The share weighted by the full idf:** held-out structured MRR fell to 0.90. "Nest.js backend framework" went from 1 to 2, because "backend" is rarer than "framework".
- **The capped weights, squared:** held-out recall@5 fell to 29.

## Consequences
- `search`, the MCP `search` tool and the app's Search share the change: they all call `searchJournals`. `suggest` and `recall` rank their own way and are unchanged.
- A note matching more of a short query ranks above one matching fewer, unless the second matches its one word far better; the share scales the score, it doesn't sort by it.
- Spec §5 describes L this way.
