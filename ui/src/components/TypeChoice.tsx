// The type of a bare name, for Add and Check a package. Its own file, so the first files, which
// share fields.tsx with the inbox's review form, don't carry it (docs/ui.md §10).
import { useId } from "react";
import type { PackageType } from "../api.ts";

export function TypeChoice({ value, onChange }: { value: PackageType | ""; onChange: (type: PackageType | "") => void }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        Type of a bare name
      </label>
      <select id={id} name="type" className="select" value={value} onChange={(e) => onChange(e.target.value as PackageType | "")}>
        <option value="">From the project's manifests</option>
        <option value="npm">npm</option>
        <option value="pypi">pypi</option>
        <option value="cargo">cargo</option>
        <option value="huggingface">Hugging Face model (owner/name)</option>
        <option value="huggingface-dataset">Hugging Face dataset (owner/name)</option>
      </select>
    </div>
  );
}
