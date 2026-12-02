// The Project view's repository (docs/ui.md §7): which repository the shared notes belong to, whether
// they are committed and pushed, the block mode switch, and, before there are any, the button that turns them on. In the
// later chunk: only the Project view shows them.
import { useEffect, useState } from "react";
import { write, type BlockModeJson, type ProjectInfoJson } from "../api.ts";
import { blockModeHelp, blockModeSaved, hostLabel, pullFirstLine, turnOnLabel } from "../logic/project.ts";
import { visible } from "../logic/text.ts";
import { EmptyState } from "./common.tsx";
import { OpenProject, SwitchProject, type SwitcherProps } from "./ProjectSwitcher.tsx";

// The repository's name, linked to its web page when there is one, its host, and Switch project
// (decision 0070), shown even while git hasn't answered or can't; then the sharing line and, once the
// project journal exists, the block mode switch (decision 0069), with or without git. Without `info`
// at all, there is no project: the page that opens one (App passes none, to keep its first files small).
export function RepositoryLine({ info, ...switcher }: { info?: ProjectInfoJson | null } & SwitcherProps) {
  if (info === undefined) return <OpenProject {...switcher} />;
  const repository = info?.repository;
  const name = repository ? visible(repository.name) : "";
  return (
    <div className="repository" aria-label="Repository">
      <div className="repository-head">
        {repository ? (
          <p className="repository-name">
            {repository.url ? (
              <a href={repository.url} target="_blank" rel="noopener noreferrer">
                {name}
              </a>
            ) : (
              <span>{name}</span>
            )}
            <span className="repository-host">{visible(hostLabel(repository))}</span>
          </p>
        ) : null}
        <SwitchProject {...switcher} />
      </div>
      {repository && info?.sharing ? <p className="repository-sharing">{info.sharing}</p> : null}
      {!info || info.block_mode === null ? null : <BlockModeSwitch on={info.block_mode} settingsError={info.settings_error} />}
    </div>
  );
}

// Off / On, saved at once (POST /api/project/block-mode). Its call stays in this chunk.
function BlockModeSwitch({ on: shown, settingsError }: { on: boolean; settingsError: string | null }) {
  const [on, setOn] = useState(shown);
  const [error, setError] = useState(settingsError);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    setOn(shown);
    setError(settingsError);
  }, [shown, settingsError]);
  const change = async (next: boolean) => {
    if (busy || (next === on && !error)) return;
    setBusy(true);
    try {
      const saved = await write<BlockModeJson>("POST", "/api/project/block-mode", { on: next });
      setOn(saved.block_mode);
      setError(null);
      setStatus(blockModeSaved(saved.block_mode));
    } catch (failure) {
      setStatus(`Couldn't change block mode. ${(failure as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="block-mode">
      <div className="block-mode-row">
        <span className="block-mode-label" id="block-mode-label">
          Block mode
        </span>
        <div className="segmented" role="radiogroup" aria-labelledby="block-mode-label" aria-describedby="block-mode-help">
          {[false, true].map((value) => (
            <button key={String(value)} type="button" role="radio" aria-checked={on === value && !error} disabled={busy} onClick={() => void change(value)}>
              {value ? "On" : "Off"}
            </button>
          ))}
        </div>
      </div>
      <p className="repository-sharing" id="block-mode-help">
        {blockModeHelp(on, error)}
      </p>
      <p className="repository-sharing" role="status">
        {status}
      </p>
    </div>
  );
}

// Also the confirm's first line when copying a note before shared notes are on (AdoptPanel).
export function SharedNotesSentence() {
  return (
    <>
      This repository has no shared notes yet. Shared notes live in <code translate="no">.magpie/</code> inside the repository, so once you commit and push it, everyone who clones it, and their agents, sees them.
    </>
  );
}

export function SharedNotesOff({ info, onTurnOn }: { info: ProjectInfoJson | null; onTurnOn: () => void }) {
  const pullFirst = pullFirstLine(info);
  return (
    <EmptyState
      action={
        <button type="button" className="button primary" onClick={onTurnOn}>
          {visible(turnOnLabel(info?.repository ?? null))}
        </button>
      }
    >
      <SharedNotesSentence />
      {pullFirst ? ` ${pullFirst}` : null}
    </EmptyState>
  );
}
