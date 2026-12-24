// The homepage terminal's commands. Nothing runs for real: files live in memory and are read-only.
import { introduce, LOCKED, shellFiles, type FileNode, type ShellData } from "./shell-files";

export type Span = { text: string; kind?: "dim" | "command" | "path"; href?: string };
export type Line = Span[];
export type Result = { lines: Line[]; cwd: string; clear?: boolean; open?: string };
type Dir = { [name: string]: FileNode };
/** A path inside the diary. The class keeps it apart from a folder that has a file called "locked". */
class Locked {
  readonly locked: string;
  readonly closed = true;
  constructor(path: string) { this.locked = path; }
}

export const HOME = "/home/dinhtruong";
export const GREETING = "Hi, I'm Dinh Truong Phan, a coder who likes playing music.";
export const HINT: Line = [{ text: "Type ", kind: "dim" }, { text: "help", kind: "command" }, { text: " for commands, or ", kind: "dim" }, { text: "python -m main", kind: "command" }, { text: " to meet me.", kind: "dim" }];

/** "/home/dinhtruong/blog" → "~/blog" */
export const tilde = (path: string) => (path === HOME || path.startsWith(HOME + "/") ? "~" + path.slice(HOME.length) : path);
const plain = (text: string): Line => [{ text }];
const lines = (text: string) => text.replace(/\n$/, "").split("\n").map(plain);

const HELP: [string, string][] = [
  ["python -m main", "Who I am, what I do and make"],
  ["ls, cd, pwd, tree", "Look around"],
  ["cat, head, tail", "Read a file"],
  ["open <file>", "Open a blog post"],
  ["hello, whoami, play", "Say hi"],
  ["history, clear", "Past commands, empty screen"],
  ["Tab", "Complete a name"],
  ["Esc", "Leave the terminal"],
  ["Alt+Enter", "Focus the terminal"],
  [":", "Site shortcuts (empty line)"],
];
const COMMANDS = ["cat", "cd", "clear", "date", "echo", "head", "hello", "help", "history", "ls", "open", "play", "pwd", "python", "tail", "tree", "whoami"];
const EDITORS = ["vi", "vim", "nvim", "nano", "emacs", "code", "zed"];
/** Commands that would change files, with what they say when they cannot. */
const WRITERS: Record<string, (name: string) => string> = {
  rm: (n) => `rm: cannot remove '${n}': Permission denied`,
  rmdir: (n) => `rmdir: failed to remove '${n}': Permission denied`,
  touch: (n) => `touch: cannot touch '${n}': Permission denied`,
  mkdir: (n) => `mkdir: cannot create directory '${n}': Permission denied`,
  mv: (n) => `mv: cannot move '${n}': Permission denied`,
  cp: (n) => `cp: cannot copy to '${n}': Permission denied`,
  ln: (n) => `ln: failed to create link '${n}': Permission denied`,
  chmod: (n) => `chmod: changing permissions of '${n}': Operation not permitted`,
  chown: (n) => `chown: changing ownership of '${n}': Operation not permitted`,
  tee: (n) => `tee: ${n}: Permission denied`,
  truncate: (n) => `truncate: cannot open '${n}' for writing: Permission denied`,
  sed: (n) => `sed: couldn't edit '${n}': Permission denied`,
};

type Word = { text: string; quoted: boolean };
/** Splits a line into words the way a shell does, or says which quote is open. */
function words(input: string): Word[] | string {
  const out: Word[] = [];
  let word = null as Word | null;
  let quote = "";
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quote) {
      if (c === quote) quote = "";
      else word!.text += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word = word ? { ...word, quoted: true } : { text: "", quoted: true };
    } else if (c === "\\" && i + 1 < input.length) word = { text: (word?.text ?? "") + input[++i], quoted: true };
    else if (/\s/.test(c)) {
      if (word) out.push(word);
      word = null;
    } else if (/[;&|<>]/.test(c)) {
      if (word) out.push(word);
      word = null;
      const twice = input[i + 1] === c;
      out.push({ text: twice ? c + c : c, quoted: false });
      if (twice) i++;
    } else word = { text: (word?.text ?? "") + c, quoted: word?.quoted ?? false };
  }
  if (quote) return quote;
  if (word) out.push(word);
  return out;
}

export function createShell(data: ShellData, practicing: string) {
  const home = shellFiles(data);
  const root: Dir = { home: { dinhtruong: home } };

  const resolve = (path: string, cwd: string) => {
    const full = path === "~" || path.startsWith("~/") ? HOME + path.slice(1) : path.startsWith("/") ? path : `${cwd}/${path}`;
    const parts: string[] = [];
    for (const part of full.split("/")) {
      if (part === "..") parts.pop();
      else if (part && part !== ".") parts.push(part);
    }
    return "/" + parts.join("/");
  };
  /** The file or folder at an absolute path; undefined when missing, Locked for the diary and all below it. */
  const find = (path: string): string | Dir | undefined | Locked => {
    let node: FileNode | undefined = root;
    let at = "";
    for (const part of path.split("/").filter(Boolean)) {
      if (typeof node !== "object" || node === null || !Object.hasOwn(node, part)) return undefined;
      at += "/" + part;
      node = node[part];
      if (node === LOCKED) return new Locked(path);
    }
    return node as string | Dir;
  };
  const isLocked = (node: ReturnType<typeof find>): node is Locked => node instanceof Locked;
  const isDir = (node: ReturnType<typeof find>): node is Dir => typeof node === "object" && !isLocked(node);

  const denied = (path: string): Line[] => lines(`Traceback (most recent call last):
  File "/usr/lib/diary/guard.py", line 7, in open_diary
    raise PermissionError(EACCES, "Permission denied", path)
PermissionError: [Errno 13] Permission denied: '${path}'`);

  const expand = (word: Word, cwd: string): string[] => {
    if (word.quoted || !word.text.includes("*")) return [word.text];
    const cut = word.text.lastIndexOf("/") + 1;
    const dir = find(resolve(word.text.slice(0, cut) || ".", cwd));
    if (!isDir(dir)) return [word.text];
    const pattern = new RegExp("^" + word.text.slice(cut).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*") + "$");
    const found = names(dir, word.text[cut] === ".").filter((name) => pattern.test(name));
    return found.length ? found.map((name) => word.text.slice(0, cut) + name) : [word.text];
  };
  const names = (dir: Dir, all: boolean) => Object.keys(dir).filter((name) => all || !name.startsWith(".")).sort((a, b) => a.replace(/^\W+/, "").localeCompare(b.replace(/^\W+/, ""), "en"));
  const nameOf = (name: string, node: FileNode): Span => ({ text: name, kind: typeof node === "string" ? undefined : "path" });

  function ls(args: string[], cwd: string): Line[] {
    const flags = args.filter((a) => /^-./.test(a)).join("");
    const bad = /[^-alh1ARrtF]/.exec(flags);
    if (bad && !args.includes("--all")) return [plain(`ls: invalid option -- '${bad[0]}'`)];
    const paths = args.filter((a) => !/^-./.test(a));
    const row = (entries: [string, FileNode][]): Line[] => {
      if (flags.includes("l")) {
        const size = (node: FileNode) => (typeof node === "string" ? new TextEncoder().encode(node).length : 4096).toString();
        const width = Math.max(0, ...entries.map(([, node]) => size(node).length));
        return entries.map(([name, node]) => [
          { text: `${node === LOCKED ? "drwx------" : typeof node === "string" ? "-r--r--r--" : "dr-xr-xr-x"} root ${size(node).padStart(width)} `, kind: "dim" }, nameOf(name, node)]);
      }
      if (flags.includes("1") || entries.reduce((n, [name]) => n + name.length + 2, 0) > 76) return entries.map(([name, node]) => [nameOf(name, node)]);
      return entries.length ? [entries.flatMap(([name, node], i) => (i ? [{ text: "  " }, nameOf(name, node)] : [nameOf(name, node)]))] : [];
    };
    const out: Line[] = [];
    const files: [string, FileNode][] = [];
    const dirs: [string, Dir][] = [];
    for (const path of paths.length ? paths : ["."]) {
      const node = find(resolve(path, cwd));
      if (node === undefined) out.push(plain(`ls: cannot access '${path}': No such file or directory`));
      else if (isLocked(node)) out.push(...denied(node.locked));
      else if (isDir(node)) dirs.push([path, node]);
      else files.push([path, node]);
    }
    out.push(...row(files));
    dirs.forEach(([path, dir], i) => {
      if (paths.length > 1) out.push(...(i || out.length ? [plain("")] : []), plain(`${path}:`));
      const all = /[aA]/.test(flags);
      out.push(...row([...(flags.includes("a") ? [[".", dir], ["..", dir]] as [string, FileNode][] : []), ...names(dir, all).map((name): [string, FileNode] => [name, dir[name]])]));
    });
    return out;
  }

  function tree(path: string, cwd: string): Line[] {
    const top = find(resolve(path, cwd));
    if (isLocked(top)) return denied(top.locked);
    if (!isDir(top)) return [plain(`${path}  [error opening dir]`)];
    const out: Line[] = [[{ text: path, kind: "path" }]];
    const walk = (dir: Dir, indent: string) => names(dir, false).forEach((name, i, all) => {
      const last = i === all.length - 1;
      const node = dir[name];
      out.push([{ text: indent + (last ? "└── " : "├── "), kind: "dim" }, nameOf(name, node), ...(node === LOCKED ? [{ text: "  [Permission denied]", kind: "dim" as const }] : [])]);
      if (node && typeof node === "object") walk(node, indent + (last ? "    " : "│   "));
    });
    walk(top, "");
    return out;
  }

  function read(command: "cat" | "head" | "tail", args: string[], cwd: string): Line[] {
    let count = 10;
    const paths: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const n = /^-n?(\d+)$/.exec(args[i]);
      if (n && command !== "cat") count = Number(n[1]);
      else if (args[i] === "-n" && command !== "cat") count = Number(args[++i]) || 10;
      else if (!/^-./.test(args[i])) paths.push(args[i]);
    }
    if (!paths.length) return [plain(`${command}: missing file name. Try: ${command} main.py`)];
    return paths.flatMap((path, i) => {
      const node = find(resolve(path, cwd));
      if (node === undefined) return [plain(command === "cat" ? `cat: ${path}: No such file or directory` : `${command}: cannot open '${path}' for reading: No such file or directory`)];
      if (isLocked(node)) return denied(node.locked);
      if (isDir(node)) return [plain(command === "cat" ? `cat: ${path}: Is a directory` : `${command}: error reading '${path}': Is a directory`)];
      const all = lines(node);
      const part = command === "head" ? all.slice(0, count) : command === "tail" ? all.slice(Math.max(0, all.length - count)) : all;
      return paths.length > 1 && command !== "cat" ? [...(i ? [plain("")] : []), plain(`==> ${path} <==`), ...part] : part;
    });
  }

  function python(command: string, args: string[], cwd: string): Line[] {
    const [first, second] = args;
    if (first === "-V" || first === "--version") return [plain("Python 3.13.1")];
    if (first === undefined || first === "-i" || first === "-c") return [plain(`${command}: only the files here can be run. Try: ${command} -m main`)];
    if (first === "-m") {
      if (!second) return [plain("Argument expected for the -m option")];
      const base = second.replace(/\./g, "/");
      const file = find(resolve(`${base}.py`, cwd));
      if (typeof file === "string") return run(resolve(`${base}.py`, cwd), true);
      if (isDir(find(resolve(base, cwd))) && !second.includes("/")) return [plain(`/usr/bin/${command}: No module named ${second}.__main__; '${second}' is a package and cannot be directly executed`)];
      return [plain(`/usr/bin/${command}: No module named ${second}`)];
    }
    if (first.startsWith("-")) return [plain(`unknown option ${first}`)];
    const path = resolve(first, cwd);
    const node = find(path);
    if (node === undefined) return [plain(`${command}: can't open file '${path}': [Errno 2] No such file or directory`)];
    if (isLocked(node)) return denied(node.locked);
    if (isDir(node)) return [plain(`/usr/bin/${command}: can't find '__main__' module in '${path}'`)];
    if (!path.endsWith(".py")) return lines(`  File "${path}", line 1\nSyntaxError: invalid syntax`);
    return run(path, false);
  }
  function run(path: string, asModule: boolean): Line[] {
    if (path === `${HOME}/main.py`) return introduce(data);
    const source = find(path) as string;
    const at = source.split("\n").findIndex((l) => /^from \./.test(l));
    if (at < 0 || asModule) return [];
    return lines(`Traceback (most recent call last):
  File "${path}", line ${at + 1}, in <module>
    ${source.split("\n")[at]}
ImportError: attempted relative import with no known parent package`);
  }

  function one(input: Word[], cwd: string, previous: string, history: string[]): Result & { failed?: boolean } {
    const redirect = input.findIndex((w) => !w.quoted && /^>>?$/.test(w.text));
    if (redirect >= 0) {
      const target = input[redirect + 1]?.text;
      return { cwd, failed: true, lines: [plain(target ? `bash: ${target}: Permission denied` : "bash: syntax error near unexpected token `newline'")] };
    }
    const [{ text: command }, ...rest] = input;
    const args = rest.flatMap((word) => expand(word, cwd));
    const files = args.filter((a) => !a.startsWith("-"));
    const say = (...out: Line[]): Result => ({ cwd, lines: out });
    const fail = (...out: Line[]) => ({ cwd, lines: out, failed: true });

    if (Object.hasOwn(WRITERS, command)) {
      const targets = ["mv", "cp", "ln"].includes(command) ? files.slice(-1) : ["chmod", "chown", "sed"].includes(command) ? files.slice(1) : files;
      if (!targets.length) return fail(plain(`${command}: missing operand`));
      return fail(...targets.flatMap((name) => {
        const node = find(resolve(name, cwd));
        return isLocked(node) ? denied(node.locked) : [plain(WRITERS[command](name))];
      }));
    }
    if (EDITORS.includes(command)) {
      const node = files[0] ? find(resolve(files[0], cwd)) : undefined;
      if (isLocked(node)) return fail(...denied(node.locked));
      return fail(plain(`${command}: ${files[0] ?? tilde(cwd)}: Permission denied (read-only)`), ...(typeof node === "string" ? [[{ text: "To read it: ", kind: "dim" }, { text: `cat ${files[0]}`, kind: "command" }] as Line] : []));
    }
    switch (command) {
      case "hello": return say(plain(GREETING), HINT);
      case "help": return say(...HELP.map(([name, what]): Line => [{ text: name.padEnd(21), kind: "command" }, { text: what, kind: "dim" }]));
      case "whoami": return say(plain("dinhtruong"));
      case "play": return say([{ text: `♪ ${practicing || "Something on the guitar"}. Imagine it, the speakers are off.`, kind: "command" }]);
      case "date": return say(plain(new Date().toString().replace(/ \(.*/, "")));
      case "pwd": return say(plain(cwd));
      case "echo": return say(plain(args.join(" ")));
      case "history": return say(...history.map((h, i) => plain(`${String(i + 1).padStart(4)}  ${h}`)));
      case "clear": return { cwd, lines: [], clear: true };
      case "ls": return say(...ls(args, cwd));
      case "ll": return say(...ls(["-l", ...args], cwd));
      case "la": return say(...ls(["-la", ...args], cwd));
      case "tree": return say(...tree(files[0] ?? ".", cwd));
      case "cat": case "head": case "tail": return say(...read(command, args, cwd));
      case "less": case "more": return say(...read("cat", args, cwd));
      case "python": case "python3": return say(...python(command, args, cwd));
      case "cd": {
        if (args.length > 1) return fail(plain("bash: cd: too many arguments"));
        const to = args[0] === "-" ? previous : resolve(args[0] ?? "~", cwd);
        const node = find(to);
        if (isLocked(node)) return fail(...denied(node.locked));
        if (node === undefined) return fail(plain(`bash: cd: ${args[0]}: No such file or directory`));
        if (!isDir(node)) return fail(plain(`bash: cd: ${args[0]}: Not a directory`));
        return { cwd: to, lines: args[0] === "-" ? [plain(tilde(to))] : [] };
      }
      case "open": case "xdg-open": {
        if (!files[0]) return fail(plain("open: which file? Look in blog/"));
        const path = resolve(files[0], cwd);
        const node = find(path);
        if (isLocked(node)) return fail(...denied(node.locked));
        if (node === undefined) return fail(plain(`open: ${files[0]}: No such file or directory`));
        const post = typeof node === "string" ? /\nRead it: (\/blog\/\S+)\n$/.exec(node)?.[1] : undefined;
        if (path.startsWith(`${HOME}/blog/`) && post) return { cwd, lines: [plain(`Opening ${post}`)], open: post };
        return path === `${HOME}/blog` ? { cwd, lines: [plain("Opening /blog")], open: "/blog" } : say(...(isDir(node) ? ls([files[0]], cwd) : read("cat", [files[0]], cwd)));
      }
      case "sudo": case "su": return fail(plain("dinhtruong is not in the sudoers file. This incident will be reported."));
      case "exit": case "logout": return say(plain("There is no way out, only Esc."));
      case "pip": case "pip3": case "uv": case "npm": case "apt": case "apt-get": return fail(plain(`${command}: Permission denied: this system is read-only`));
      case "git": return fail(plain("fatal: not a git repository. The real one: https://github.com/dtruong46me/coder-thich-choi-dan"));
    }
    if (command.includes("/")) {
      const node = find(resolve(command, cwd));
      if (isLocked(node)) return fail(...denied(node.locked));
      return fail(plain(`bash: ${command}: ${node === undefined ? "No such file or directory" : isDir(node) ? "Is a directory" : "Permission denied"}`));
    }
    return fail([{ text: `bash: ${command}: command not found. Try `, kind: "dim" }, { text: "help", kind: "command" }, { text: ".", kind: "dim" }]);
  }

  return {
    run(input: string, cwd: string, previous: string, history: string[]): Result {
      const all = words(input.replace(/(^|\s)#.*$/, ""));
      if (typeof all === "string") return { cwd, lines: [plain(`bash: unexpected EOF while looking for matching \`${all}'`)] };
      const result: Result = { cwd, lines: [] };
      let rest = all;
      while (rest.length) {
        const end = rest.findIndex((w) => !w.quoted && /^([;|]|&&?|\|\||<<?)$/.test(w.text));
        const part = end < 0 ? rest : rest.slice(0, end);
        const operator = end < 0 ? "" : rest[end].text;
        if (!part.length) return { ...result, lines: [...result.lines, plain(`bash: syntax error near unexpected token \`${operator}'`)] };
        if (["|", "&", "<", "<<"].includes(operator)) return { ...result, lines: [...result.lines, plain(`bash: ${operator}: not supported in this terminal`)] };
        const next = one(part, result.cwd, previous, history);
        if (next.cwd !== result.cwd) previous = result.cwd;
        result.lines = next.clear ? [] : [...result.lines, ...next.lines];
        result.cwd = next.cwd;
        result.clear ||= next.clear;
        result.open ??= next.open;
        rest = end < 0 ? [] : rest.slice(end + 1);
        // "a && b" skips b when a fails, "a || b" skips b when a works.
        if (rest.length && ((operator === "&&" && next.failed) || (operator === "||" && !next.failed))) {
          const stop = rest.findIndex((w) => !w.quoted && w.text === ";");
          rest = stop < 0 ? [] : rest.slice(stop + 1);
        }
      }
      return result;
    },
    /** The line with its last word completed, and the choices when there are several. */
    complete(input: string, cwd: string): { value: string; choices: string[] } {
      const word = /[^\s;&|<>]*$/.exec(input)![0];
      const before = input.slice(0, input.length - word.length);
      const first = /(^|[;&|])\s*$/.test(before);
      const cut = word.lastIndexOf("/") + 1;
      const dir = find(resolve(word.slice(0, cut) || ".", cwd));
      const modules = /python3?\s+-m\s+$/.test(before);
      const start = word.slice(cut);
      const entry = (name: string, node: FileNode) => {
        if (typeof node !== "string") return name + "/";
        if (!modules) return name + " ";
        return name.endsWith(".py") ? name.slice(0, -3) + " " : "";
      };
      const found = first && !cut ? COMMANDS.map((name) => name + " ") : isDir(dir) ? names(dir, start.startsWith(".")).map((name) => entry(name, dir[name])) : [];
      const matches = found.filter((name) => name && name.startsWith(start));
      if (!matches.length) return { value: input, choices: [] };
      let common = matches[0];
      for (const name of matches) while (!name.startsWith(common)) common = common.slice(0, -1);
      return { value: before + word.slice(0, cut) + common, choices: matches.length > 1 && common === start ? matches.map((name) => name.trim()) : [] };
    },
  };
}
