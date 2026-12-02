// The project switcher (decision 0070, docs/ui.md §7): the recently used repositories and "Open a
// folder". In the later chunk with its calls, so the first files never carry it. A switch changes the
// project for every view and every open tab: the server tells each tab, this one too, with the
// project-changed event, and App reads the project's data again.
import { useEffect, useId, useRef, useState } from "react";
import { api, get, write, type ApiError } from "../api.ts";
import type { ProjectsJson } from "../../../src/core/recent-projects.ts";
import { Icon } from "../icons.tsx";
import { projectDrafts, projectName, projectState, unsavedLine } from "../logic/projects.ts";
import { homePath, visible } from "../logic/text.ts";

export interface SwitcherProps {
  drafts: Map<string, unknown>; // the unsaved forms, by note key: the project's are discarded by a switch
}

// The Project view's header: a button that opens the menu under the repository's name.
export function SwitchProject(props: SwitcherProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <>
      <button ref={button} type="button" className="button ghost switch-project" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon name="folder" />
        Switch project
      </button>
      {open ? <ProjectMenu id={id} {...props} onClose={close} /> : null}
    </>
  );
}

// The Project view when the app was started outside a git repository: the menu, open.
export function OpenProject(props: SwitcherProps) {
  return (
    <div className="page">
      <h1 className="page-title">Open a project</h1>
      <p className="page-lede">RepoMagpie was started outside a git repository, so there are no shared notes to show. Open a repository to see its shared notes.</p>
      <ProjectMenu {...props} />
    </div>
  );
}

// The recent projects, newest first, and the field for a folder's path. Escape closes it when it is
// a menu (onClose).
function ProjectMenu({ id, drafts, onClose }: SwitcherProps & { id?: string; onClose?: () => void }) {
  const [doc, setDoc] = useState<ProjectsJson | null>(null);
  const [home, setHome] = useState<string | null>(null); // folders under it show with ~
  const [listError, setListError] = useState<string | null>(null);
  const [path, setPath] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useId();
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    get<ProjectsJson>("/api/projects").then(setDoc, (error: ApiError) => setListError(error.message));
    api.settings().then((settings) => setHome(settings.home), () => {});
  }, []);

  // A row's folder, or the typed one; a typed path's error stays under the field.
  const open = async (target: string, typed: boolean) => {
    setBusy(true);
    try {
      setDoc(await write<ProjectsJson>("POST", "/api/projects/open", { path: target }));
      setPath("");
      setProblem(null);
      setListError(null);
      onClose?.();
    } catch (error) {
      const failure = error as ApiError;
      if ((failure.document as ProjectsJson | null)?.projects) setDoc(failure.document as ProjectsJson);
      if (typed) setProblem(failure.message);
      else setListError(failure.message);
    } finally {
      setBusy(false);
    }
  };
  // Its row and button go, so focus stays in the menu (Escape still closes it).
  const forget = (target: string) => {
    menu.current?.focus();
    write<ProjectsJson>("POST", "/api/projects/forget", { path: target }).then(setDoc, (error: ApiError) => setListError(error.message));
  };
  const unsaved = unsavedLine(projectDrafts(drafts.keys()));

  return (
    <div
      ref={menu}
      tabIndex={-1}
      id={id}
      className="project-menu"
      role="group"
      aria-label="Switch project"
      onKeyDown={(e) => {
        if (e.key === "Escape" && onClose) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <h2 className="section-label">Recent projects</h2>
      {doc === null ? (
        listError ? null : <p className="field-help">Loading…</p>
      ) : doc.projects.length ? (
        <ul className="project-list" aria-label="Recent projects">
          {doc.projects.map((project) => {
            const name = visible(projectName(project));
            const state = projectState(project);
            return (
              <li key={project.path} className={project.found ? "project-row" : "project-row missing"}>
                <button type="button" className="project-open" disabled={busy || !project.found || project.current} aria-current={project.current || undefined} onClick={() => void open(project.path, false)}>
                  <span className="project-line">
                    <span className="project-name">{name}</span>
                    {state ? <span className="project-state">{visible(state)}</span> : null}
                  </span>
                  <span className="project-path">{visible(homePath(project.path, home))}</span>
                </button>
                <button type="button" className="button ghost" aria-label={`Forget ${name}`} title="Remove from this list; the folder stays as it is" onClick={() => forget(project.path)}>
                  Forget
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="field-help">No recent projects yet. A repository is added when you start repomagpie ui in it or open it here.</p>
      )}
      {listError ? (
        <p className="field-error" role="alert">
          {visible(listError)}
        </p>
      ) : null}
      <form
        className="field"
        onSubmit={(e) => {
          e.preventDefault();
          if (path.trim()) void open(path, true);
        }}
      >
        <label className="field-label" htmlFor={field}>
          Open a folder
        </label>
        <div className="input-row">
          <input
            id={field}
            className="input mono-input"
            value={path}
            onChange={(e) => {
              setPath(e.target.value);
              setProblem(null);
            }}
            placeholder="Paste the folder's full path"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={problem ? true : undefined}
            aria-describedby={`${field}-help`}
          />
          <button type="submit" className="button secondary" disabled={busy || !path.trim()}>
            {busy ? "Opening…" : "Open"}
          </button>
        </div>
        {problem ? (
          <p className="field-error" role="alert">
            {visible(problem)}
          </p>
        ) : null}
        <p className="field-help" id={`${field}-help`}>
          A folder inside a repository opens the repository. Agents and hooks don't follow this switch: they use the folder they run in.
        </p>
        {unsaved ? <p className="field-help">{unsaved}</p> : null}
      </form>
    </div>
  );
}
