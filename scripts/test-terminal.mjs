// `npm test`: the homepage terminal must print what its Python files really print, and never let anyone write or read the diary.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

registerHooks({ resolve: (id, context, next) => next(/^\.\.?\/[\w/-]+$/.test(id) ? id + ".ts" : id, context) });
const { shellFiles, typingRhythm } = await import("../apps/web/lib/shell-files.ts");
const { createShell, HOME } = await import("../apps/web/lib/shell.ts");

const data = {
  site: "Coder", siteDescription: 'A "quoted" notebook \\ slash', name: "Phan Dinh Truong", about: ["Xin chào, 日本語", "Second\nparagraph"],
  facts: [["Based in", "Tokyo"], ["Work", "ML Engineer"]], projects: [["Chords", "Tiptap extension"]], now: [], contact: [["Email", "a@b.dev"]],
  posts: [["n2", "N2の文法", "2026-12-23"], ["design", "System Design", "2026-12-24"], ["design-2", "More", "2026-12-24"]].map(([slug, title, date]) => ({ slug, title, date, excerpt: "Text", minutes: 1, collection: "" })),
};
const shell = createShell(data, "Blackbird");
const run = (input, cwd = HOME) => {
  const result = shell.run(input, cwd, HOME, []);
  return { ...result, text: result.lines.map((l) => l.map((s) => s.text).join("")).join("\n") };
};

test("python -m main matches real Python", (t) => {
  if (spawnSync("python3", ["--version"]).status !== 0) return t.skip("python3 is not installed");
  const dir = mkdtempSync(join(tmpdir(), "shell-"));
  const write = (at, node) => {
    if (typeof node === "string") return writeFileSync(at, node);
    mkdirSync(at, { recursive: true });
    for (const [name, child] of Object.entries(node ?? {})) write(join(at, name), child);
  };
  write(dir, shellFiles(data));
  const real = spawnSync("python3", ["-I", "-c", "import runpy,sys; sys.path.insert(0, '.'); runpy.run_module('main', run_name='__main__')"], { cwd: dir, encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" } });
  rmSync(dir, { recursive: true });
  assert.equal(real.stderr, "");
  assert.equal(run("python -m main").text + "\n", real.stdout);
  assert.equal(run("python3 main.py").text, run("cd blog && python ../main.py").text);
});

test("moving around and reading", () => {
  assert.equal(run("ls").text, "blog  diary  dinhtruong  main.py  README.md");
  assert.equal(run("cd dinhtruong; pwd").text, `${HOME}/dinhtruong`);
  assert.equal(run("cd ..").cwd, "/home");
  assert.equal(run("cd ../../..").cwd, "/");
  assert.equal(run("cat ~/main.py").text, run("cat main.py").text);
  assert.match(run("cat dinhtruong/*.py").text, /class DinhTruongPhan/);
  assert.match(run("cat main.py").text, /from dinhtruong import DinhTruongPhan as DinhTruong/);
  assert.equal(run("cat nope").text, "cat: nope: No such file or directory");
  assert.equal(run("cd nope && ls").text, "bash: cd: nope: No such file or directory");
  assert.equal(run("open blog/2026-12-23-n2.md").open, "/blog/n2");
  assert.equal(run("python -m main", "/home").text, "/usr/bin/python: No module named main");
  assert.equal(run("echo 'a > b'").text, "a > b");
  for (const odd of ["constructor", "cat __proto__", "cat constructor", "ls -z", "'", ";", "&& ls", "cat blog/", "python", "| ls"]) assert(run(odd).text, odd);
  assert.deepEqual(shell.complete("cat ma", HOME), { value: "cat main.py ", choices: [] });
  assert.equal(shell.complete("python -m ma", HOME).value, "python -m main ");
  assert.equal(shell.complete("cd dinh", HOME).value, "cd dinhtruong/");
});

test("read-only, and the diary stays closed", () => {
  for (const input of ["rm -rf blog", "touch x", "mkdir x", "echo hi > main.py", "echo hi >> x", "vim main.py", "nano x", "mv main.py x", "cp main.py x", "chmod 777 main.py", "sed -i s/a/b/ main.py"])
    assert.match(run(input).text, /Permission denied|not permitted/, input);
  for (const input of ["ls diary", "cd diary", "cat diary/x", "cat diary", "cd diary/a/b", "tree diary", "open diary", "python diary/x.py", "vim diary/x", "cat blog/../diary/x", "ls -la ~/diary"]) {
    assert.match(run(input).text, /Traceback[\s\S]*PermissionError: \[Errno 13\]/, input);
    assert.equal(run(input).cwd, HOME);
  }
});

test("hello is typed differently every time", () => {
  const all = Array.from({ length: 200 }, () => typingRhythm());
  assert(new Set(all.map(String)).size > 190);
  for (const times of all) assert(times.length === 6 && times.every((t, i) => !i || t > times[i - 1]) && times[0] <= 300 && times[5] < 2200, String(times));
});
