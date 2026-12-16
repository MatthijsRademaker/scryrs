import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const rulesFolder = ".agents/rules";
const doubleQuoted = /^"(?:[^"\\]|\\["\\/bfnrt]|\\u[0-9a-fA-F]{4})*"$/;
const singleQuoted = /^'(?:[^']|'')*'$/;

// The `paths` globs of a rule's frontmatter, which must be a block list of quoted strings, and the text after the frontmatter.
export function parseRule(text, file) {
  const lines = text.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n").split("\n");
  if (lines[0] !== "---") return { paths: undefined, body: lines.join("\n") };
  const end = lines.indexOf("---", 1);
  if (end < 0) throw new Error(`${file}: the frontmatter is not closed`);
  const front = lines.slice(1, end);
  const body = lines.slice(end + 1).join("\n");
  const keys = front.flatMap((line, index) => (line.startsWith("paths:") ? [index] : []));
  if (keys.length === 0) return { paths: undefined, body };
  if (keys.length > 1) throw new Error(`${file}: paths: duplicate key`);
  if (front[keys[0]].slice("paths:".length).trim() !== "") throw new Error(`${file}: paths: must be a block list of quoted strings`);
  const paths = [];
  let indent;
  for (const line of front.slice(keys[0] + 1)) {
    if (/^\s*(?:#.*)?$/.test(line)) continue;
    const lead = line.match(/^[ \t]*/)[0];
    if (lead === "") break;
    const item = line.slice(lead.length).trimEnd().match(/^- (.*)$/)?.[1];
    indent ??= lead;
    const quoted = item !== undefined && (doubleQuoted.test(item) || singleQuoted.test(item));
    if (lead !== indent || !quoted) throw new Error(`${file}: paths: each item must be a quoted string on its own "- " line`);
    const glob = item.startsWith('"') ? JSON.parse(item) : item.slice(1, -1).replaceAll("''", "'");
    if (glob === "") throw new Error(`${file}: paths: empty item`);
    paths.push(glob);
  }
  if (paths.length === 0) throw new Error(`${file}: paths: must be a block list of at least one quoted string`);
  return { paths, body };
}

// Every rule file under the project's rules folder, in byte order of path, each as its project-relative path, globs and body.
function loadRules(cwd) {
  const files = [];
  const walk = (relative) => {
    for (const dirent of readdirSync(path.join(cwd, relative), { withFileTypes: true })) {
      const child = `${relative}/${dirent.name}`;
      if (dirent.isDirectory()) walk(child);
      else if (dirent.isFile() && dirent.name.endsWith(".md")) files.push(child);
    }
  };
  if (existsSync(path.join(cwd, rulesFolder))) walk(rulesFolder);
  return files
    .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
    .map((file) => ({ path: file, ...parseRule(readFileSync(path.join(cwd, file), "utf8"), file) }));
}

export default function rulesLoader(pi) {
  const added = new Set();

  pi.on("before_agent_start", (event, ctx) => {
    const contextFiles = event.systemPromptOptions.contextFiles;
    for (const rule of loadRules(ctx.cwd)) {
      if (rule.paths || contextFiles.some((file) => file.path === rule.path)) continue;
      contextFiles.push({ path: rule.path, content: rule.body });
    }
  });

  pi.on("tool_result", (event, ctx) => {
    if (event.isError || typeof event.input?.path !== "string") return;
    const relative = path.relative(ctx.cwd, path.resolve(ctx.cwd, event.input.path));
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return;
    const target = relative.split(path.sep).join("/");
    const matched = loadRules(ctx.cwd)
      .filter((rule) => rule.paths && !added.has(rule.path) && rule.paths.some((glob) => path.matchesGlob(target, glob)));
    if (matched.length === 0) return;
    for (const rule of matched) added.add(rule.path);
    return { content: [...event.content, ...matched.map((rule) => ({ type: "text", text: rule.body }))] };
  });

  pi.on("session_start", () => added.clear());
}
