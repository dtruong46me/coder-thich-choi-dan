// The files shown by the homepage terminal: a small Python package that introduces the author.
// `python -m main` in the terminal prints what these files print in real Python; `npm test` compares the two.

export type ShellData = {
  site: string;
  siteDescription: string;
  name: string;
  about: string[];
  facts: [string, string][];
  projects: [string, string][];
  now: [string, string][];
  contact: [string, string][];
  /** Newest first. */
  posts: { slug: string; title: string; excerpt: string; date: string; minutes: number; collection: string }[];
};

export type FileNode = string | null | { [name: string]: FileNode };

/** Shown as folder that nobody but the owner may open. */
export const LOCKED = null;

const REPO = "https://github.com/dtruong46me/coder-thich-choi-dan";

export const postFile = (post: { slug: string; date: string }) => `${post.date}-${post.slug}.md`;
const line = (text: string) => text.replace(/\s+/g, " ").trim();
/** JSON strings are valid Python strings. */
const str = (text: string) => JSON.stringify(line(text));
const list = (items: string[]) => (items.length ? `[\n${items.map((item) => `    ${item},\n`).join("")}]` : "[]");
const pairs = (rows: [string, string][]) => list(rows.map(([a, b]) => `(${str(a)}, ${str(b)})`));

const MAIN = `"""Who am I? Run: python -m main"""

from dinhtruong import DinhTruongPhan as DinhTruong


def main() -> None:
    me = DinhTruong()
    me.introduce()


if __name__ == "__main__":
    main()
`;

const PERSON = `from pathlib import Path

from . import profile
from .projects import PROJECTS

BLOG = Path(__file__).parent.parent / "blog"


class DinhTruongPhan:
    """A coder who likes playing music."""

    def __init__(self) -> None:
        self.name = profile.NAME
        self.projects = PROJECTS

    def posts(self) -> list[tuple[str, str]]:
        """Date and title of the latest posts."""
        files = sorted(BLOG.glob("*.md"), reverse=True)[:5]
        titles = [f.read_text(encoding="utf-8").splitlines()[0] for f in files]
        return [(f.name[:10], t.removeprefix("# ")) for f, t in zip(files, titles)]

    def introduce(self) -> None:
        print(self.name)
        for paragraph in profile.ABOUT:
            print()
            print(paragraph)
        self._section("Profile", profile.FACTS)
        self._section("Projects", self.projects)
        self._section("Now", profile.NOW)
        self._section("Blog", self.posts())
        self._section("Contact", profile.CONTACT)

    @staticmethod
    def _section(title: str, rows: list[tuple[str, str]]) -> None:
        if not rows:
            return
        width = max(len(label) for label, _ in rows)
        print()
        print(f"# {title}")
        for label, text in rows:
            print(f"{label:<{width}}  {text}")
`;

export function shellFiles(data: ShellData): { [name: string]: FileNode } {
  return {
    ".bashrc": `export PS1='\\u@\\h:\\w\\$ '\nalias ll='ls -l'\nalias la='ls -la'\n`,
    "README.md": `# ${line(data.site)}

The person behind this site, as a small Python package.

    python -m main

- main.py      start here
- dinhtruong/  the package
- blog/        posts
- diary/       private
`,
    blog: Object.fromEntries(data.posts.map((post) => [postFile(post),
      `# ${line(post.title)}\n\n${[post.date, `${post.minutes} min read`, post.collection].filter(Boolean).join(" · ")}\n\n${post.excerpt ? line(post.excerpt) + "\n\n" : ""}Read it: /blog/${post.slug}\n`])),
    diary: LOCKED,
    dinhtruong: {
      "__init__.py": `from .person import DinhTruongPhan\n\n__all__ = ["DinhTruongPhan"]\n`,
      "person.py": PERSON,
      "profile.py": `NAME = ${str(data.name)}

ABOUT = ${list(data.about.map(str))}

FACTS = ${pairs(data.facts)}

NOW = ${pairs(data.now)}

CONTACT = ${pairs(data.contact)}
`,
      "projects.py": `PROJECTS = ${pairs([[data.site, `${data.siteDescription ? `${data.siteDescription} ` : ""}${REPO}`], ...data.projects])}\n`,
    },
    "main.py": MAIN,
  };
}

/** What main.py prints. Keep in step with PERSON above. */
export function introduce(data: ShellData): { text: string; kind?: "command" | "dim"; href?: string }[][] {
  const out: ReturnType<typeof introduce> = [[{ text: line(data.name), kind: "command" }]];
  for (const paragraph of data.about) out.push([{ text: "" }], [{ text: line(paragraph) }]);
  const section = (title: string, rows: [string, string, string?][]) => {
    if (!rows.length) return;
    const width = Math.max(...rows.map(([label]) => [...line(label)].length));
    out.push([{ text: "" }], [{ text: `# ${title}`, kind: "command" }]);
    for (const [label, text, href] of rows)
      out.push([{ text: line(label) + " ".repeat(width - [...line(label)].length + 2), kind: "dim" }, { text: line(text), href }]);
  };
  section("Profile", data.facts);
  section("Projects", [[data.site, `${data.siteDescription ? `${data.siteDescription} ` : ""}${REPO}`], ...data.projects]);
  section("Now", data.now);
  section("Blog", [...data.posts].sort((a, b) => (postFile(a) < postFile(b) ? 1 : -1)).slice(0, 5).map((post) => [post.date, post.title, `/blog/${post.slug}`]));
  section("Contact", data.contact);
  return out;
}

/** Times (ms) at which "hello" is typed, then Enter. New on every call: another speed, another place to hesitate, a quick double l. */
export function typingRhythm(random: () => number = Math.random): number[] {
  const between = (low: number, high: number) => low + random() * (high - low);
  const speed = between(0.7, 1.35);
  const pause = Math.floor(random() * 4) + 1; // before e, l, l or o
  let time = between(120, 300);
  return [0, 1, 2, 3, 4, 5].map((key) => {
    if (key > 0) {
      const base = key === 3 ? between(45, 95) : key === 5 ? between(180, 340) : between(80, 190);
      time += base * speed + (key === pause ? between(180, 480) : 0);
    }
    return Math.round(time);
  });
}
