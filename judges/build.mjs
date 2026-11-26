import { readFile, mkdir, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const dist = new URL("./dist/", import.meta.url);

function replace(source, before, after) {
  const first = source.indexOf(before);
  if (first === -1 || source.indexOf(before, first + before.length) !== -1) {
    throw new Error(`Expected exactly one static build marker: ${before}`);
  }
  return source.replace(before, after);
}

async function read(relativePath) {
  return readFile(new URL(relativePath, root), "utf8");
}

const [html, css, app, desk, tickets, browserApi, notice, noticeStyle] = await Promise.all([
  read("public/index.html"),
  read("public/styles.css"),
  read("public/app.js"),
  read("lib/desk.mjs"),
  read("lib/tickets.mjs"),
  read("judges/browser-api.mjs"),
  read("judges/notice.html"),
  read("judges/notice.css"),
]);

let page = replace(html, 'href="/styles.css"', 'href="./styles.css"');
page = replace(page, 'src="/app.js"', 'src="./app.js"');
page = replace(page, 'href="/" aria-label="FixRelay home"', 'href="./" aria-label="FixRelay home"');
page = replace(page, '<main class="container workspace" id="workbench">', `<main class="container workspace" id="workbench">\n${notice.trimEnd()}`);

let appModule = replace(app, "await fetch(path, options)", "await browserFetch(path, options)");
appModule = replace(appModule, "const modeLabels = {", 'const modeLabels = {\n  browser: "Browser sandbox",');
appModule = replace(appModule, 'connection.mode === "local" ? "local" : "live"', 'connection.mode === "browser" || connection.mode === "local" ? "local" : "live"');
appModule = 'import { browserFetch, sessionStorage } from "./browser-api.js";\n\n' + appModule;

let deskModule = replace(desk, "import { randomUUID } from 'node:crypto';",
  "const randomUUID = () => globalThis.crypto.randomUUID();");
deskModule = replace(deskModule, "'./tickets.mjs'", "'./tickets.js'");

await mkdir(dist, { recursive: true });
const files = {
  "index.html": page,
  "styles.css": css + "\n" + noticeStyle,
  "app.js": appModule,
  "desk.js": deskModule,
  "tickets.js": tickets,
  "browser-api.js": browserApi,
  ".nojekyll": "",
};
await Promise.all(Object.entries(files).map(([file, content]) => writeFile(new URL(file, dist), content)));
console.log(`Built FixRelay browser sandbox in ${dist.pathname}`);
