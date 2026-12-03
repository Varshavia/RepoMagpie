// A Hugging Face model's or dataset's own fields on its note page (decision 0073): task, downloads,
// likes and the date it last changed, as the Hub counted them at the note's last refresh. In the later
// chunk: only Hugging Face notes show it, so the first files don't carry it (docs/ui.md §10).
import { visible } from "../logic/text.ts";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const count = (value: unknown) => (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null);

export function HubDetails({ frontmatter }: { frontmatter: Record<string, unknown> }) {
  const task = typeof frontmatter.task === "string" ? frontmatter.task : null;
  const downloads = count(frontmatter.downloads);
  const likes = count(frontmatter.likes);
  const modified = typeof frontmatter.modified === "string" ? frontmatter.modified : null;
  if (task === null && downloads === null && likes === null && modified === null) return null;
  return (
    <ul className="chips" aria-label="On Hugging Face">
      {task ? <li className="chip meta" title="Task">{visible(task)}</li> : null}
      {downloads !== null ? <li className="chip meta" title={`${downloads.toLocaleString("en-US")} downloads in the last 30 days, at the last refresh`}>{compact.format(downloads)} downloads</li> : null}
      {likes !== null ? <li className="chip meta" title={`${likes.toLocaleString("en-US")} likes, at the last refresh`}>{compact.format(likes)} likes</li> : null}
      {modified ? <li className="chip meta" title="Last changed on Hugging Face">updated {visible(modified)}</li> : null}
    </ul>
  );
}
