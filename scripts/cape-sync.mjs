#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const DOCS_CAPE_DIR = path.join(REPO_ROOT, "docs", "cape");
const REPO_PROJECT_DIR = path.join(DOCS_CAPE_DIR, "project");
const TOKENS_OUT_PATH = path.join(DOCS_CAPE_DIR, "tokens.json");
const README_OUT_PATH = path.join(DOCS_CAPE_DIR, "README.md");

const DEFAULT_PROJECT_ID = "01MAHTTQW1R4D64AAG9BKDENFE";
const DEFAULT_PROJECT_NAME = "Mis Pesitos";
const DEFAULT_PROJECT_SLUG = "mis-pesitos";
const CAPE_SETTINGS_PATH = path.join(
  os.homedir(),
  "Library",
  "Application Support",
  "Cape",
  "settings.json",
);

const IGNORED_NAMES = new Set([".DS_Store", "Thumbs.db"]);

function isIgnoredEntry(name) {
  return IGNORED_NAMES.has(name) || name.startsWith("._");
}

function parseArgs(argv) {
  const args = {
    command: null,
    workspace: process.env.CAPE_WORKSPACE || null,
    project: process.env.CAPE_PROJECT || null,
    force: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("-") && !args.command) {
      args.command = token;
      continue;
    }
    if (token === "--force" || token === "-f") {
      args.force = true;
      continue;
    }
    if (token === "--workspace" || token === "-w") {
      args.workspace = argv[i + 1] ?? null;
      i += 1;
      continue;
    }
    if (token.startsWith("--workspace=")) {
      args.workspace = token.slice("--workspace=".length);
      continue;
    }
    if (token === "--project" || token === "-p") {
      args.project = argv[i + 1] ?? null;
      i += 1;
      continue;
    }
    if (token.startsWith("--project=")) {
      args.project = token.slice("--project=".length);
      continue;
    }
    if (token === "--help" || token === "-h") {
      args.command = "help";
    }
  }

  return args;
}

function printUsage() {
  console.log(`Uso:
  pnpm cape:sync   [--workspace <ruta>] [--project <id-o-nombre>]
  pnpm cape:import [--workspace <ruta>] [--project <id-o-nombre>] [--force]

Comandos:
  sync    Copia el proyecto desde tu workspace local de Cape hacia docs/cape/
          y regenera docs/cape/tokens.json y docs/cape/README.md.
  import  Copia docs/cape/project/ hacia tu workspace local de Cape
          (para traer cambios después de un git pull en otra Mac).

Variables opcionales:
  CAPE_WORKSPACE   Sobreescribe la ruta detectada desde settings.json de Cape.
  CAPE_PROJECT     ID o nombre del proyecto (por defecto: "${DEFAULT_PROJECT_NAME}").`);
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function resolveCapeWorkspace(override) {
  if (override) {
    const resolved = path.resolve(override);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(
        `El workspace indicado no existe o no es una carpeta: ${resolved}`,
      );
    }
    return resolved;
  }

  if (process.platform !== "darwin") {
    throw new Error(
      "Cape sólo está disponible en macOS. En Windows/Linux podés consultar los diseños sincronizados directamente en docs/cape/ (README.md, tokens.json y project/).",
    );
  }

  if (!fs.existsSync(CAPE_SETTINGS_PATH)) {
    throw new Error(
      `No se encontró la configuración de Cape en ${CAPE_SETTINGS_PATH}. Abrí Cape al menos una vez o pasá CAPE_WORKSPACE=<ruta>.`,
    );
  }

  const settings = readJsonSafe(CAPE_SETTINGS_PATH);
  if (!settings || typeof settings.workspace !== "string" || !settings.workspace) {
    throw new Error(
      `No se pudo leer la clave "workspace" desde ${CAPE_SETTINGS_PATH}. Pasá CAPE_WORKSPACE=<ruta> manualmente.`,
    );
  }

  const workspace = path.resolve(settings.workspace);
  if (!fs.existsSync(workspace) || !fs.statSync(workspace).isDirectory()) {
    throw new Error(
      `El workspace configurado en Cape no existe en disco: ${workspace}`,
    );
  }

  return workspace;
}

function discoverProjects(rootDir, currentDir = rootDir, found = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const hasProjectJson = entries.some(
    (entry) => entry.isFile() && entry.name === "project.json",
  );

  if (hasProjectJson && currentDir !== rootDir) {
    const meta = readJsonSafe(path.join(currentDir, "project.json"));
    if (meta && typeof meta === "object") {
      found.push({ dir: currentDir, meta });
    }
    return found;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (isIgnoredEntry(entry.name)) continue;
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    discoverProjects(rootDir, path.join(currentDir, entry.name), found);
  }

  return found;
}

function getExpectedProjectTarget(override) {
  if (override) {
    return { id: override, name: override };
  }
  const repoMeta = readJsonSafe(path.join(REPO_PROJECT_DIR, "project.json"));
  return {
    id: typeof repoMeta?.id === "string" ? repoMeta.id : DEFAULT_PROJECT_ID,
    name:
      typeof repoMeta?.name === "string" ? repoMeta.name : DEFAULT_PROJECT_NAME,
  };
}

function findProjectInWorkspace(workspace, target) {
  const projects = discoverProjects(workspace);

  const byId = projects.find((item) => item.meta.id === target.id);
  if (byId) return byId;

  const targetNameLower = target.name.toLowerCase();
  const byName = projects.find(
    (item) =>
      typeof item.meta.name === "string" &&
      item.meta.name.toLowerCase() === targetNameLower,
  );
  if (byName) return byName;

  return null;
}

function mirrorDir(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });

  const srcEntries = fs
    .readdirSync(srcDir, { withFileTypes: true })
    .filter((entry) => !isIgnoredEntry(entry.name));

  const srcNames = new Set(srcEntries.map((entry) => entry.name));

  for (const existing of fs.readdirSync(destDir, { withFileTypes: true })) {
    if (isIgnoredEntry(existing.name) || !srcNames.has(existing.name)) {
      fs.rmSync(path.join(destDir, existing.name), {
        recursive: true,
        force: true,
      });
    }
  }

  let copiedFiles = 0;
  for (const entry of srcEntries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copiedFiles += mirrorDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      copiedFiles += 1;
    }
  }

  return copiedFiles;
}

function resolveCssAlias(rawValue, map, visited = new Set()) {
  if (typeof rawValue !== "string") {
    return { alias: null, resolved: rawValue };
  }
  const match = rawValue.trim().match(/^var\((--[^,)]+)(?:,\s*([^)]+))?\)$/);
  if (!match) {
    return { alias: null, resolved: rawValue.trim() };
  }
  const refName = match[1].trim();
  const fallback = match[2]?.trim() ?? null;
  if (visited.has(refName)) {
    return { alias: refName, resolved: rawValue.trim() };
  }
  visited.add(refName);
  const nextVal = map.get(refName);
  if (nextVal === undefined) {
    return { alias: refName, resolved: fallback ?? rawValue.trim() };
  }
  const nested = resolveCssAlias(nextVal, map, visited);
  return { alias: refName, resolved: nested.resolved };
}

function parseTokensFromHtml(html) {
  const tokenStyleMatch = html.match(
    /<style\s+data-cape-tokens[^>]*>([\s\S]*?)<\/style>/i,
  );
  if (!tokenStyleMatch) return null;

  const baseTokens = new Map();
  const propRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g;
  let match;
  while ((match = propRegex.exec(tokenStyleMatch[1])) !== null) {
    baseTokens.set(match[1].trim(), match[2].trim());
  }

  if (baseTokens.size === 0) return null;

  let themeNames = ["Default"];
  let themeOverrides = {};
  let groups = {};

  const themeStyleMatch = html.match(
    /<style\s+data-cape-themes[^>]*>[\s\S]*?\/\*cape-themes\s+(\{[\s\S]*?\})\s*\*\/[\s\S]*?<\/style>/i,
  );
  if (themeStyleMatch) {
    try {
      const parsed = JSON.parse(themeStyleMatch[1]);
      if (Array.isArray(parsed.names) && parsed.names.length > 0) {
        themeNames = parsed.names;
      }
      if (parsed.values && typeof parsed.values === "object") {
        themeOverrides = parsed.values;
      }
      if (parsed.groups && typeof parsed.groups === "object") {
        groups = parsed.groups;
      }
    } catch {
      // Si el comentario de temas no es JSON válido, seguimos con el tema base.
    }
  }

  const themeMaps = themeNames.map((_, index) => {
    const merged = new Map(baseTokens);
    const overrides = themeOverrides[String(index)];
    if (overrides && typeof overrides === "object") {
      for (const [k, v] of Object.entries(overrides)) {
        if (typeof v === "string") {
          merged.set(k, v.trim());
        }
      }
    }
    return merged;
  });

  const sortedNames = Array.from(baseTokens.keys()).sort((a, b) =>
    a.localeCompare(b),
  );

  const tokens = sortedNames.map((name) => {
    const values = {};
    themeNames.forEach((themeName, index) => {
      const rawValue = themeMaps[index].get(name) ?? baseTokens.get(name);
      const { alias, resolved } = resolveCssAlias(rawValue, themeMaps[index]);
      values[themeName] = {
        value: rawValue,
        alias,
        resolved,
      };
    });

    return {
      name,
      group: typeof groups[name] === "string" ? groups[name] : "Ungrouped",
      values,
    };
  });

  return {
    themes: themeNames,
    baseTheme: themeNames[0],
    total: tokens.length,
    tokens,
  };
}

function extractProjectTokens(projectDir, projectMeta) {
  const pages = Array.isArray(projectMeta.pages) ? projectMeta.pages : [];
  for (const page of pages) {
    const frames = Array.isArray(page.frames) ? page.frames : [];
    for (const frame of frames) {
      if (typeof frame.file !== "string") continue;
      const htmlPath = path.join(projectDir, frame.file);
      if (!fs.existsSync(htmlPath)) continue;
      const html = fs.readFileSync(htmlPath, "utf8");
      const parsed = parseTokensFromHtml(html);
      if (parsed) {
        return {
          project: projectMeta.name,
          projectId: projectMeta.id,
          edited: projectMeta.edited ?? null,
          ...parsed,
        };
      }
    }
  }
  return null;
}

function toMarkdownLinkPath(relPath) {
  return relPath
    .split(path.sep)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function generateReadme(projectDir, projectMeta, tokenData) {
  const lines = [];
  const pages = Array.isArray(projectMeta.pages) ? projectMeta.pages : [];
  const totalFrames = pages.reduce(
    (sum, page) => sum + (Array.isArray(page.frames) ? page.frames.length : 0),
    0,
  );

  lines.push(`# Diseño en Cape — ${projectMeta.name}`);
  lines.push("");
  lines.push(
    `Copia sincronizada del proyecto **${projectMeta.name}** de Cape (\`${projectMeta.id}\`) para consultar, versionar y mantener el design system en GitHub (compatible con macOS y Windows).`,
  );
  lines.push("");
  lines.push("> [!NOTE]");
  lines.push(
    '> `src/app/globals.css` usa `@import "tailwindcss" source(none);` + `@source "../";`, por lo que `docs/cape/` no afecta al bundle, ni a Tailwind, ni a TypeScript/ESLint.',
  );
  lines.push("");
  lines.push("## Flujo de trabajo");
  lines.push("");
  lines.push(
    "- **En macOS (con Cape):** editá en Cape (manualmente o vía MCP) y corré `pnpm cape:sync` antes de hacer `git commit` / `git push`.",
  );
  lines.push(
    "- **En otra Mac después de `git pull`:** cerrá Cape (o recargá después), corré `pnpm cape:import` y el proyecto queda actualizado en tu workspace local de Cape (detectado automáticamente desde `~/Library/Application Support/Cape/settings.json`).",
  );
  lines.push(
    "- **En Windows / Linux (sin Cape):** consultá [`tokens.json`](./tokens.json), las capturas `shot.png` y los archivos `index.html` dentro de `project/` directamente en el navegador o desde tu editor/agente.",
  );
  lines.push("");
  lines.push("## Estructura");
  lines.push("");
  lines.push(
    `- [\`project/project.json\`](./project/project.json): manifiesto nativo de Cape (${pages.length} páginas, ${totalFrames} frames).`,
  );
  if (tokenData) {
    lines.push(
      `- [\`tokens.json\`](./tokens.json): ${tokenData.total} design tokens extraídos automáticamente (temas: ${tokenData.themes.map((t) => `\`${t}\``).join(", ")}).`,
    );
  }
  lines.push(
    "- `project/`: copia fiel de la carpeta del proyecto en Cape (HTML editable + capturas `shot.png`).",
  );
  lines.push("");
  lines.push("## Índice de páginas y frames");
  lines.push("");

  for (const page of pages) {
    const iconSuffix = page.icon ? ` (\`${page.icon}\`)` : "";
    lines.push(`### ${page.name}${iconSuffix}`);
    lines.push("| Frame | Ancho | HTML | Captura |");
    lines.push("| --- | ---: | --- | --- |");

    const frames = Array.isArray(page.frames) ? page.frames : [];
    for (const frame of frames) {
      const htmlRel = path.posix.join("project", frame.file);
      const shotRelPosix = path.posix.join(
        "project",
        path.posix.dirname(frame.file),
        "shot.png",
      );
      const shotAbs = path.join(
        projectDir,
        path.dirname(frame.file),
        "shot.png",
      );
      const widthLabel = typeof frame.width === "number" ? `${frame.width}px` : "—";
      const htmlLink = `[index.html](./${toMarkdownLinkPath(htmlRel)})`;
      const shotLink = fs.existsSync(shotAbs)
        ? `[shot.png](./${toMarkdownLinkPath(shotRelPosix)})`
        : "—";

      lines.push(
        `| \`${frame.name}\` | ${widthLabel} | ${htmlLink} | ${shotLink} |`,
      );
    }
    lines.push("");
  }

  if (tokenData && tokenData.tokens.length > 0) {
    lines.push("## Design Tokens");
    lines.push("");
    const grouped = new Map();
    for (const token of tokenData.tokens) {
      if (!grouped.has(token.group)) grouped.set(token.group, []);
      grouped.get(token.group).push(token);
    }

    const themeHeaders = tokenData.themes.join(" | ");
    const themeSeparators = tokenData.themes.map(() => "---").join(" | ");

    for (const [groupName, items] of grouped.entries()) {
      lines.push(`### ${groupName}`);
      lines.push(`| Token | ${themeHeaders} |`);
      lines.push(`| --- | ${themeSeparators} |`);
      for (const item of items) {
        const cols = tokenData.themes.map((theme) => {
          const entry = item.values[theme];
          if (!entry) return "—";
          if (entry.alias) {
            return `\`${entry.value}\` → \`${entry.resolved}\``;
          }
          return `\`${entry.value}\``;
        });
        lines.push(`| \`${item.name}\` | ${cols.join(" | ")} |`);
      }
      lines.push("");
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function cleanLegacySnapshotFiles() {
  const legacyItems = ["manifest.json", "pages", "screenshots"];
  for (const name of legacyItems) {
    const target = path.join(DOCS_CAPE_DIR, name);
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true });
    }
  }
}

function runSync(args) {
  const workspace = resolveCapeWorkspace(args.workspace);
  const target = getExpectedProjectTarget(args.project);
  const found = findProjectInWorkspace(workspace, target);

  if (!found) {
    throw new Error(
      `No se encontró el proyecto "${target.name}" (id: ${target.id}) dentro de ${workspace}.`,
    );
  }

  cleanLegacySnapshotFiles();
  const copiedFiles = mirrorDir(found.dir, REPO_PROJECT_DIR);
  const tokenData = extractProjectTokens(REPO_PROJECT_DIR, found.meta);

  if (tokenData) {
    fs.writeFileSync(
      TOKENS_OUT_PATH,
      `${JSON.stringify(tokenData, null, 2)}\n`,
      "utf8",
    );
  }

  const readme = generateReadme(REPO_PROJECT_DIR, found.meta, tokenData);
  fs.writeFileSync(README_OUT_PATH, readme, "utf8");

  console.log(`✓ Proyecto "${found.meta.name}" sincronizado desde Cape → docs/cape/`);
  console.log(`  Origen:  ${found.dir}`);
  console.log(`  Destino: ${REPO_PROJECT_DIR} (${copiedFiles} archivos)`);
  if (tokenData) {
    console.log(
      `  Tokens:  ${tokenData.total} tokens (${tokenData.themes.join(" / ")}) → docs/cape/tokens.json`,
    );
  }
  console.log(`  Índice:  docs/cape/README.md`);
}

function runImport(args) {
  const repoProjectJsonPath = path.join(REPO_PROJECT_DIR, "project.json");
  if (!fs.existsSync(repoProjectJsonPath)) {
    throw new Error(
      `No existe ${repoProjectJsonPath}. Corré primero "pnpm cape:sync" en la Mac donde está el proyecto original.`,
    );
  }

  const repoMeta = readJsonSafe(repoProjectJsonPath);
  if (!repoMeta || typeof repoMeta.id !== "string") {
    throw new Error(`El archivo ${repoProjectJsonPath} no es válido.`);
  }

  const workspace = resolveCapeWorkspace(args.workspace);
  const target = getExpectedProjectTarget(args.project);
  const existing = findProjectInWorkspace(workspace, target);
  const destDir = existing
    ? existing.dir
    : path.join(workspace, DEFAULT_PROJECT_SLUG);

  if (existing && !args.force) {
    const localEdited = Date.parse(existing.meta.edited ?? "");
    const repoEdited = Date.parse(repoMeta.edited ?? "");
    if (
      Number.isFinite(localEdited) &&
      Number.isFinite(repoEdited) &&
      localEdited > repoEdited
    ) {
      throw new Error(
        `Tu copia local en Cape (${existing.meta.edited}) es más reciente que la del repo (${repoMeta.edited}). Si querés sobreescribirla igual, corré "pnpm cape:import -- --force".`,
      );
    }
  }

  const copiedFiles = mirrorDir(REPO_PROJECT_DIR, destDir);
  console.log(`✓ Proyecto "${repoMeta.name}" importado desde docs/cape/ → Cape`);
  console.log(`  Origen:  ${REPO_PROJECT_DIR}`);
  console.log(`  Destino: ${destDir} (${copiedFiles} archivos)`);
  console.log(
    "  Nota: si Cape estaba abierto, cerralo y volvé a abrirlo para recargar los cambios.",
  );
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.command || args.command === "help") {
    printUsage();
    process.exit(args.command === "help" ? 0 : 1);
  }

  try {
    if (args.command === "sync") {
      runSync(args);
    } else if (args.command === "import") {
      runImport(args);
    } else {
      console.error(`Comando desconocido: "${args.command}"\n`);
      printUsage();
      process.exit(1);
    }
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

main();
