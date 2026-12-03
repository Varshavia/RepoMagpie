// The type a note's id names, as people and recall read it: the PURL type, except that a Hugging Face
// dataset (pkg:huggingface/<owner>/<name>?type=dataset) is "huggingface-dataset" (decision 0073).
// No imports: the app's lists use it too. "" when the id isn't a PURL.
export function subjectType(id: string | null | undefined): string {
  const type = id?.match(/^pkg:([^/?#@]+)\//)?.[1] ?? "";
  return type === "huggingface" && /[?&]type=dataset(?:[&#]|$)/.test(id ?? "") ? "huggingface-dataset" : type;
}
