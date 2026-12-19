const keys = ["title", "subtitle", "date", "author"] as const;
type Fields = Record<(typeof keys)[number], string>;

export function writeSource(fields: Fields, markdown: string, showDateHint = false) {
  const lines = keys.map(key => {
    const hint = showDateHint && key === "date" ? "  # YYYY-MM-DD" : "";
    return key + ": " + fields[key].replace(/[\r\n]+/g, " ") + hint;
  });
  return ["---", ...lines, "---", "", markdown].join("\n");
}

export function readSource(source: string) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  if (lines[0] !== "---" || lines[5] !== "---") return null;
  const fields: Fields = { title: "", subtitle: "", date: "", author: "" };
  const seen = new Set<string>();
  for (const line of lines.slice(1, 5)) {
    const match = /^(title|subtitle|date|author):\s*(.*)$/.exec(line);
    if (!match || seen.has(match[1])) return null;
    seen.add(match[1]);
    fields[match[1] as keyof Fields] = match[2].trim();
  }
  fields.date = fields.date.replace(/(?:^|\s+)#\s*YYYY-MM-DD$/, "").trim();
  if (fields.author.length > 120 || (fields.date && (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date)
      || new Date(fields.date + "T00:00:00Z").toJSON()?.slice(0, 10) !== fields.date))) return null;
  return { ...fields, markdown: lines.slice(6).join("\n").replace(/^\n/, "") };
}
