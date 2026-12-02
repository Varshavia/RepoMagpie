// The files the journal left out (decision 0032): links and files over 256 KB are never read, so a
// cloned repository can't make the app read a file elsewhere. Named here, so nothing goes missing
// without a word. In the later chunk (docs/ui.md §10): only a journal with such a file shows it.
import { Icon } from "../icons.tsx";
import { visible } from "../logic/text.ts";

export function SkippedFiles({ skipped }: { skipped: string[] }) {
  return (
    <div className="skipped-files" role="region" aria-label="Skipped files">
      <p className="text">
        <Icon name="warning" />
        {` Skipped ${skipped.length} ${skipped.length === 1 ? "file" : "files"} in this journal. RepoMagpie never reads a link, or a file over 256 KB, in a journal.`}
      </p>
      <ul>
        {skipped.map((problem) => (
          <li key={problem} className="mono">
            {visible(problem)}
          </li>
        ))}
      </ul>
    </div>
  );
}
