// Checks the docs site around its build.
//   bun scripts/verify.mjs mounts   before rspress runs: the content/ symlinks
//   bun scripts/verify.mjs output   after it: pages, slices, exclusions, links
import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fromMarkdown } from "mdast-util-from-markdown";

const appRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const contentRoot = path.join(appRoot, "content");
const outputRoot = path.join(appRoot, "doc_build");

// Each mount is a relative symlink content/<name> -> ../<name>.
const mounts = [
  "index.md",
  "glossary.md",
  "decisions",
  "epics",
  "brainstorms",
];

// The vision and roadmap are mounted from their project-contract slots, and only when mapped.
const slotMounts = ["vision", "roadmap"];
const projectRoot = path.dirname(appRoot);

// Slot to the locations of its rows in the AGENTS.md ## Project contract table.
// A missing file, section or row leaves a slot unmapped.
function contractRows() {
  const rows = new Map(slotMounts.map((slot) => [slot, []]));
  const file = path.join(projectRoot, "AGENTS.md");
  if (!existsSync(file)) return rows;
  const lines = readFileSync(file, "utf8").split("\n");
  const start = lines.findIndex((line) => line.trim() === "## Project contract");
  if (start < 0) return rows;
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2} /.test(line)) break;
    if (!line.trim().startsWith("|")) continue;
    const [slot, location = ""] = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
    if (rows.has(slot) && location) rows.get(slot).push(location.replace(/^`([^`]+)`$/, "$1"));
  }
  return rows;
}

function slotProblems() {
  const problems = [];
  for (const [slot, locations] of contractRows()) {
    const label = `content/${slot}.md`;
    const mount = path.join(contentRoot, `${slot}.md`);
    if (locations.length > 1) {
      problems.push(`${slot} slot has ${locations.length} rows in AGENTS.md; ${label} needs one`);
      continue;
    }
    if (locations.length === 0) {
      if (lstatExists(mount)) problems.push(`${slot} slot is not mapped in AGENTS.md, but ${label} exists`);
      continue;
    }
    const page = path.resolve(projectRoot, locations[0]);
    if (!existsSync(page)) {
      problems.push(`${slot} slot maps ${locations[0]}, which is missing; ${label} has no page`);
      continue;
    }
    if (!lstatExists(mount)) {
      problems.push(`${slot} slot: missing mount ${label} for ${locations[0]}`);
      continue;
    }
    const link = lstatSync(mount).isSymbolicLink() && readlinkSync(mount);
    if (!link || path.isAbsolute(link)) {
      problems.push(`${slot} slot: ${label} is not a relative symlink`);
      continue;
    }
    const actual = existsSync(mount) ? realpathSync.native(mount) : path.resolve(contentRoot, link);
    if (actual !== realpathSync.native(page))
      problems.push(`${slot} slot: mount points elsewhere: ${label}; expected ${locations[0]}; actual ${actual}`);
  }
  return problems;
}

// Kept on disk but out of the site: rspress.config.ts excludes them from routes.
const unbuilt = /^brainstorms\/(transcripts|archive)(\/|$)/;

const slices = ["project", "epics", "decisions", "brainstorms"];

function fail(mode, problems) {
  process.stderr.write(`verify ${mode} failed:\n  ${problems.join("\n  ")}\n`);
  process.exit(1);
}

function lstatExists(file) {
  try {
    lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

function verifyMounts() {
  const problems = [];
  for (const name of mounts) {
    const mount = path.join(contentRoot, name);
    const label = `content/${name}`;
    if (!lstatExists(mount)) {
      problems.push(`missing mount: ${label}`);
      continue;
    }
    if (!lstatSync(mount).isSymbolicLink()) {
      problems.push(`mount is not a symlink: ${label}`);
      continue;
    }
    const link = readlinkSync(mount);
    if (path.isAbsolute(link)) {
      problems.push(`mount is not a relative symlink: ${label} -> ${link}`);
      continue;
    }
    const target = path.join(appRoot, name);
    if (!existsSync(target)) {
      problems.push(`mount target is missing: ${label} expects ${name} in the docs folder`);
      continue;
    }
    // realpathSync.native canonicalises both sides the same way on Windows too.
    const expected = realpathSync.native(target);
    const actual = existsSync(mount)
      ? realpathSync.native(mount)
      : path.resolve(contentRoot, link);
    if (actual !== expected)
      problems.push(`mount points elsewhere: ${label}; expected ${expected}; actual ${actual}`);
  }
  problems.push(...slotProblems());
  if (problems.length > 0) fail("mounts", problems);
}

// Markdown pages reachable through content/, as paths relative to it.
function mountedPages(relative = "") {
  const pages = [];
  for (const entry of readdirSync(path.join(contentRoot, relative)).sort()) {
    const page = path.posix.join(relative, entry);
    if (entry.startsWith(".") || unbuilt.test(page)) continue;
    if (statSync(path.join(contentRoot, page)).isDirectory())
      pages.push(...mountedPages(page));
    else if (/\.mdx?$/.test(entry)) pages.push(page);
  }
  return pages;
}

// Built files under doc_build/ with the given extension, skipping assets.
function builtFiles(extension, relative = "") {
  const files = [];
  for (const entry of readdirSync(path.join(outputRoot, relative), { withFileTypes: true })) {
    const file = path.posix.join(relative, entry.name);
    if (file === "static") continue;
    if (entry.isDirectory()) files.push(...builtFiles(extension, file));
    else if (entry.name.endsWith(extension)) files.push(file);
  }
  return files;
}

function* markdownNodes(node) {
  yield node;
  for (const child of node.children ?? []) yield* markdownNodes(child);
}

// Use Markdown's grammar for inline, full, collapsed and shortcut references.
// Code examples and unused definitions are not links.
function markdownLinks(markdown) {
  const nodes = [...markdownNodes(fromMarkdown(markdown))];
  const definitions = new Map();
  for (const node of nodes)
    if (node.type === "definition" && !definitions.has(node.identifier))
      definitions.set(node.identifier, node.url);
  return nodes.flatMap((node) => {
    if (node.type === "link" || node.type === "image") return [node.url];
    if (node.type === "linkReference" || node.type === "imageReference")
      return definitions.has(node.identifier) ? [definitions.get(node.identifier)] : [];
    return [];
  });
}

function brokenLinks(page, built = false) {
  const source = built
    ? path.join(outputRoot, page)
    : realpathSync(path.join(contentRoot, page));
  const broken = [];
  for (const href of markdownLinks(readFileSync(source, "utf8"))) {
    const target = decodeURI(href.split(/[?#]/)[0]);
    if (target === "" || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) continue;
    let exists;
    if (built) {
      const file = target.startsWith("/")
        ? path.join(outputRoot, target)
        : path.resolve(path.dirname(source), target);
      // Links to excluded source material are deliberately not published.
      const route = path.relative(outputRoot, file).split(path.sep).join("/");
      if (unbuilt.test(route)) continue;
      exists = existsSync(file);
    } else if (target.startsWith("/")) {
      // A site path: a page must be built, any other file must be in doc_build/.
      let route = target.slice(1);
      if (route === "" || route.endsWith("/")) route += "index";
      exists = /\.[a-z0-9]+$/i.test(route) && !/\.(mdx?|html)$/.test(route)
        ? existsSync(path.join(outputRoot, route))
        : existsSync(path.join(outputRoot, `${route.replace(/\.(mdx?|html)$/, "")}.html`));
    } else {
      exists = existsSync(path.resolve(path.dirname(source), target));
    }
    if (!exists) broken.push(`broken link: ${built ? "doc_build/" : ""}${page} -> ${href}`);
  }
  return broken;
}

function verifyOutput() {
  verifyMounts();
  const problems = [];
  const sliceFiles = slices.map((slice) => `llms-${slice}.txt`);
  for (const file of ["index.html", "llms.txt", "llms-full.txt", ...sliceFiles])
    if (!existsSync(path.join(outputRoot, file)))
      problems.push(`missing build output: doc_build/${file}`);
  if (problems.length > 0) fail("output", problems);

  // Every mounted page is built as .html and .md, and nothing else is built.
  const pages = mountedPages();
  const routes = new Set(pages.map((page) => page.replace(/\.mdx?$/, "")));
  for (const route of routes)
    for (const file of [`${route}.html`, `${route}.md`])
      if (!existsSync(path.join(outputRoot, file)))
        problems.push(`page not built: ${route}.md has no doc_build/${file}`);
  for (const file of builtFiles(".html"))
    if (file !== "404.html" && !routes.has(file.replace(/\.html$/, "")))
      problems.push(`unexpected page in doc_build/: ${file}`);

  // Every built page is in exactly one slice, and every slice entry was built.
  const owners = new Map();
  for (const file of sliceFiles) {
    const text = readFileSync(path.join(outputRoot, file), "utf8");
    for (const [, route] of text.matchAll(/^- \[.*?\]\(\/([^)\s]*)\.md\)(?:: |$)/gm))
      owners.set(route, [...(owners.get(route) ?? []), file]);
  }
  for (const route of routes)
    if (!owners.has(route)) problems.push(`page in no slice: ${route}.md`);
  for (const [route, files] of owners) {
    if (!routes.has(route))
      problems.push(`slice lists a page that was not built: ${route}.md in ${files.join(", ")}`);
    if (files.length > 1)
      problems.push(`page in more than one slice: ${route}.md in ${files.join(", ")}`);
  }

  const root = readFileSync(path.join(outputRoot, "llms.txt"), "utf8");
  for (const file of sliceFiles)
    if (!root.includes(`](/${file})`)) problems.push(`llms.txt does not link ${file}`);

  // Transcripts and the archive stay out of the site and every llms*.txt.
  for (const folder of ["brainstorms/transcripts", "brainstorms/archive"])
    if (existsSync(path.join(outputRoot, folder)))
      problems.push(`excluded folder was built: doc_build/${folder}`);
  for (const file of builtFiles(".txt").filter((file) => /^llms[^/]*\.txt$/.test(file))) {
    const text = readFileSync(path.join(outputRoot, file), "utf8");
    const leaked = text.matchAll(
      /^(?:url: |- \[.*\]\()\/(brainstorms\/(?:transcripts|archive)\/[^)\s]*)/gm,
    );
    for (const [, route] of leaked) problems.push(`excluded page in ${file}: ${route}`);
  }

  for (const page of pages) {
    problems.push(...brokenLinks(page));
    const markdown = page.replace(/\.mdx?$/, ".md");
    if (existsSync(path.join(outputRoot, markdown)))
      problems.push(...brokenLinks(markdown, true));
  }

  if (problems.length > 0) fail("output", problems);
  process.stdout.write(
    `docs site verified: ${routes.size} pages in ${slices.length} slices\n`,
  );
}

const mode = process.argv[2];
if (mode === "mounts") verifyMounts();
else if (mode === "output") verifyOutput();
else fail("usage", ["bun scripts/verify.mjs <mounts|output>"]);
