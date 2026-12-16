import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@rspress/core";
import { pluginLlms } from "@rspress/plugin-llms";

interface Slice {
  name: string;
  title: string;
  description: string;
  prefixes: string[];
  // A title-only slice stays an index: its pages are listed without descriptions.
  titleOnly?: boolean;
}

interface Page {
  title: string;
  route: string;
  description: string;
}

const appDirectory = path.dirname(fileURLToPath(import.meta.url));
const contentDirectory = path.join(appDirectory, "content");
const outputDirectory = path.join(appDirectory, "doc_build");
// The site is named after the folder that holds the docs app.
const projectName = path.basename(path.dirname(appDirectory));

// The vision and roadmap are mounted only when the project contract maps them;
// verify.mjs mounts checks that before rspress runs.
const slotPages = ["/vision.md", "/roadmap.md"].filter((route) =>
  existsSync(path.join(contentDirectory, route)),
);

// Every built page belongs to exactly one slice: a route belongs to a slice
// when it starts with one of the slice's prefixes.
const slices: Slice[] = [
  {
    name: "project",
    title: "Project",
    description:
      "Home and glossary, with the vision and roadmap when the project maps them: where the project is going and the words it uses.",
    prefixes: ["/index.md", ...slotPages, "/glossary.md"],
  },
  {
    name: "epics",
    title: "Epics",
    description: "One page per epic, and the epics section page.",
    prefixes: ["/epics/"],
  },
  {
    name: "decisions",
    title: "Decisions",
    description: "One page per decision, listed by title, and the decisions section page.",
    prefixes: ["/decisions/"],
    titleOnly: true,
  },
  {
    name: "brainstorms",
    title: "Brainstorms",
    description:
      "Exploratory sessions. Non-canonical: a brainstorm binds nothing.",
    prefixes: ["/brainstorms/"],
  },
];

function sliceFile(slice: Slice): string {
  return `llms-${slice.name}.txt`;
}

// The first paragraph after the H1, flattened to one line.
function leadParagraph(markdown: string): string {
  const afterTitle = markdown.split(/^# .*$/m)[1] ?? "";
  const block = afterTitle.trim().split(/\n\s*\n/)[0] ?? "";
  return block.startsWith("#") ? "" : block.replace(/\s+/g, " ");
}

// A page's description is its first paragraph, read from the source: the
// description pluginLlms prints stops at the first line break.
function readPage(title: string, route: string): Page {
  const markdown = readFileSync(path.join(contentDirectory, decodeURI(route)), "utf8");
  return { title, route, description: leadParagraph(markdown) };
}

// pluginLlms writes one line per page, `- [title](/route.md)`, and leaves the
// home route out, so the home page is read from disk.
function builtPages(llmsTxt: string): Page[] {
  const home = readFileSync(path.join(contentDirectory, "index.md"), "utf8");
  const pages = [readPage(/^# (.+)$/m.exec(home)?.[1] ?? "Home", "/index.md")];
  for (const line of llmsTxt.split("\n")) {
    const match = /^- \[(.*)\]\((\/[^)\s]*)\)/.exec(line);
    if (match) pages.push(readPage(match[1], match[2]));
  }
  return pages;
}

function pageLine(page: Page, slice: Slice): string {
  const description = slice.titleOnly ? "" : page.description;
  return `- [${page.title}](${page.route})${description ? `: ${description}` : ""}`;
}

function writeSlices(llmsTxt: string): string {
  const pages = builtPages(llmsTxt);
  const problems: string[] = [];
  for (const page of pages) {
    const owners = slices.filter((slice) =>
      slice.prefixes.some((prefix) => page.route.startsWith(prefix)),
    );
    if (owners.length === 0) problems.push(`${page.route} is in no slice`);
    if (owners.length > 1)
      problems.push(
        `${page.route} is in more than one slice: ${owners.map((slice) => slice.name).join(", ")}`,
      );
  }
  for (const slice of slices)
    for (const prefix of slice.prefixes)
      if (!pages.some((page) => page.route.startsWith(prefix)))
        problems.push(`slice ${slice.name} lists ${prefix}, but no such page was built`);
  if (problems.length > 0)
    throw new Error(`llms.txt slices are wrong:\n  ${problems.join("\n  ")}`);

  mkdirSync(outputDirectory, { recursive: true });
  for (const slice of slices) {
    const members = pages.filter((page) =>
      slice.prefixes.some((prefix) => page.route.startsWith(prefix)),
    );
    const lines = [`# ${slice.title}`, "", slice.description, "", ...members.map((page) => pageLine(page, slice))];
    writeFileSync(path.join(outputDirectory, sliceFile(slice)), `${lines.join("\n")}\n`);
  }

  return [
    `# ${projectName}`,
    "",
    "> The project's documentation, built from its docs/ folder.",
    "",
    "## Slices",
    "",
    ...slices.map((slice) => `- [${slice.title}](/${sliceFile(slice)}): ${slice.description}`),
    "",
  ].join("\n");
}

interface MarkdownNode {
  type: string;
  url?: string;
  children?: MarkdownNode[];
}

// Rspress normalizes ./epics/ to /epics.html (or /epics.md for llms).
// Point those folder routes at the real index file in both output formats.
function sectionIndexLinks(extension: ".html" | ".md") {
  return function remarkSectionIndexLinks() {
    return (tree: MarkdownNode) => {
      function visit(node: MarkdownNode) {
        if ((node.type === "link" || node.type === "definition") &&
            node.url?.startsWith("/") && !node.url.startsWith("//")) {
          const match = /^(\/[^?#]*)\.(?:html|md)([?#].*)?$/.exec(node.url);
          if (match) {
            const source = path.join(contentDirectory, decodeURI(match[1]));
            const isPage = [".md", ".mdx"].some((suffix) => existsSync(`${source}${suffix}`));
            const hasIndex = ["index.md", "index.mdx"].some((file) =>
              existsSync(path.join(source, file)),
            );
            if (!isPage && hasIndex)
              node.url = `${match[1]}/index${extension}${match[2] ?? ""}`;
          }
        }
        for (const child of node.children ?? []) visit(child);
      }
      visit(tree);
    };
  };
}

export default defineConfig({
  root: contentDirectory,
  title: projectName,
  route: {
    exclude: ["brainstorms/transcripts/**", "brainstorms/archive/**"],
  },
  plugins: [
    pluginLlms({
      llmsTxt: { name: "llms.txt", onAfterLlmsTxtGenerate: writeSlices },
      mdFiles: { remarkPlugins: [sectionIndexLinks(".md")] },
    }),
  ],
  markdown: {
    // rspress rejects links to excluded pages such as transcripts.
    // `verify.mjs output` checks source and generated Markdown links instead.
    link: { checkDeadLinks: false },
    remarkPlugins: [sectionIndexLinks(".html")],
  },
  builderConfig: {
    // Compile each page at its path under content/, not at the symlink's
    // target, so that relative links between pages resolve to routes.
    tools: { rspack: { resolve: { symlinks: false } } },
  },
});
