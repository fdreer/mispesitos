import "server-only"

import { readFileSync } from "node:fs"
import { join } from "node:path"

/*
 * Selector de categoría que claude.ai (y cualquier host con MCP Apps) muestra
 * dentro del chat cuando el agente llama a `choose_category`. Recibe el
 * resultado de la herramienta (opciones + padres posibles), muestra una fila
 * de chips y "Nueva categoría", y devuelve la elección al chat como un
 * mensaje del usuario, para que el agente siga y guarde el movimiento.
 *
 * El iframe del host bloquea scripts de CDNs, así que el runtime de
 * `@modelcontextprotocol/ext-apps` va inlineado. Se lee del disco una sola vez
 * (el Dockerfile copia ese archivo a la imagen).
 */

export const CATEGORY_PICKER_URI = "ui://mispesitos/category-picker.html"

const BUNDLE_PATH = join(
  process.cwd(),
  "node_modules/@modelcontextprotocol/ext-apps/dist/src/app-with-deps.js",
)

let cached: string | undefined

/** El bundle de ext-apps es un módulo ES: su `export{a as B}` final pasa a `globalThis.ExtApps`. */
function extAppsBundle(): string {
  return readFileSync(BUNDLE_PATH, "utf8").replace(/export\{([^}]+)\};?\s*$/, (_, body: string) => {
    const pairs = body.split(",").map((part) => {
      const [local, exported] = part.split(" as ").map((s) => s.trim())
      return `${exported ?? local}:${local}`
    })
    return `globalThis.ExtApps={${pairs.join(",")}};`
  })
}

export function categoryPickerHtml(): string {
  cached ??= TEMPLATE.replace("/*__EXT_APPS_BUNDLE__*/", () => extAppsBundle())
  return cached
}

const TEMPLATE = /* html */ `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  :root {
    color-scheme: light dark;
    --fg: var(--color-text-primary, #1a1a1a);
    --muted: var(--color-text-secondary, #6b6b6b);
    --bg: var(--color-background-primary, transparent);
    --chip: var(--color-background-secondary, rgba(127,127,127,.10));
    --chip-hover: rgba(127,127,127,.20);
    --border: var(--color-border-primary, rgba(127,127,127,.28));
    --accent: #c7e83f;
    --accent-fg: #15170a;
    --radius: var(--border-radius-md, 10px);
    font-family: var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif);
  }
  :root.dark { --fg: var(--color-text-primary, #f2f2f2); --muted: var(--color-text-secondary, #a3a3a3); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 14px 16px 16px; background: var(--bg); color: var(--fg); font-size: 14px; }
  h1 { font-size: 14px; font-weight: 600; margin: 0 0 2px; }
  .sub { color: var(--muted); font-size: 12.5px; margin: 0 0 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  button.chip {
    font: inherit; color: var(--fg); background: var(--chip); border: 1px solid var(--border);
    border-radius: 999px; padding: 7px 13px; cursor: pointer; text-align: left; line-height: 1.25;
  }
  button.chip:hover:not(:disabled) { background: var(--chip-hover); }
  button.chip .parent { color: var(--muted); }
  button.chip.first { border-color: var(--accent); }
  button.chip.new { border-style: dashed; color: var(--muted); }
  button.chip:disabled { cursor: default; opacity: .45; }
  button.chip.picked { opacity: 1; background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
  button.chip.picked .parent { color: inherit; opacity: .7; }
  .reason { color: var(--muted); font-size: 12px; margin: 8px 0 0; }
  form { margin-top: 12px; display: grid; gap: 8px; grid-template-columns: 1fr 1fr auto; }
  form[hidden] { display: none; }
  input, select {
    font: inherit; color: var(--fg); background: var(--chip); border: 1px solid var(--border);
    border-radius: var(--radius); padding: 7px 10px; min-width: 0;
  }
  form button { font: inherit; font-weight: 600; border: 0; border-radius: var(--radius); padding: 7px 14px; background: var(--accent); color: var(--accent-fg); cursor: pointer; }
  form button:disabled { opacity: .5; cursor: default; }
  .error { color: #e5484d; font-size: 12.5px; margin: 8px 0 0; }
  .done { color: var(--muted); font-size: 12.5px; margin: 10px 0 0; }
  @media (max-width: 420px) { form { grid-template-columns: 1fr; } }
</style>
</head>
<body>
  <h1 id="title">Elegí la categoría</h1>
  <p class="sub" id="sub"></p>
  <div class="chips" id="chips"></div>
  <p class="reason" id="reason" hidden></p>
  <form id="new" hidden>
    <input id="name" placeholder="Nombre de la categoría" maxlength="60" required />
    <select id="parent"><option value="">Sin categoría padre</option></select>
    <button type="submit" id="create">Crear y usar</button>
  </form>
  <p class="error" id="error" hidden></p>
  <p class="done" id="done" hidden></p>

<script type="module">
/*__EXT_APPS_BUNDLE__*/
const { App, applyHostStyleVariables, applyDocumentTheme } = globalThis.ExtApps;
const $ = (id) => document.getElementById(id);

const app = new App({ name: "CategoryPicker", version: "1.0.0" }, {}, { autoResize: true });
let data = null;
let locked = false;

function money(amount, currency) {
  if (!amount) return "";
  try {
    return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount));
  } catch { return amount + " " + currency; }
}

function applyHost(ctx) {
  if (!ctx) return;
  if (ctx.theme) {
    document.documentElement.classList.toggle("dark", ctx.theme === "dark");
    try { applyDocumentTheme?.(ctx.theme); } catch {}
  }
  if (ctx.styles?.variables) { try { applyHostStyleVariables?.(ctx.styles.variables); } catch {} }
}

function label(path) {
  const span = document.createDocumentFragment();
  const i = path.lastIndexOf(" > ");
  if (i === -1) { span.append(path); return span; }
  const parent = document.createElement("span");
  parent.className = "parent";
  parent.textContent = path.slice(0, i) + " › ";
  span.append(parent, path.slice(i + 3));
  return span;
}

function lock(pickedButton, text) {
  locked = true;
  for (const b of document.querySelectorAll("button")) b.disabled = true;
  pickedButton?.classList.add("picked");
  $("new").hidden = true;
  $("done").hidden = false;
  $("done").textContent = text;
}

async function choose(path, button, created) {
  if (locked) return;
  const what = data.amount ? "«" + data.description + "» (" + money(data.amount, data.currency) + ")" : "«" + data.description + "»";
  lock(button, created ? "Creada y elegida: " + path : "Elegiste: " + path);
  const text = created
    ? "Creé la categoría «" + path + "». Usala para " + what + "."
    : "Para " + what + " usá la categoría «" + path + "».";
  try {
    await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
  } catch {
    $("done").textContent = "No pude avisarle al chat. Escribí: " + text;
  }
}

function render(result) {
  data = result;
  const tipo = data.kind === "income" ? "ingreso" : "gasto";
  $("title").textContent = "¿En qué categoría va este " + tipo + "?";
  $("sub").textContent = [data.description, money(data.amount, data.currency)].filter(Boolean).join(" · ");

  const chips = $("chips");
  chips.replaceChildren();
  data.options.forEach((opt, idx) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip" + (idx === 0 ? " first" : "");
    b.append(label(opt.path));
    if (opt.reason) b.title = opt.reason;
    b.addEventListener("click", () => choose(opt.path, b, false));
    chips.append(b);
  });
  const first = data.options[0];
  $("reason").hidden = !first?.reason;
  if (first?.reason) {
    const leaf = first.path.split(" > ").pop();
    $("reason").textContent = leaf + ": " + first.reason.charAt(0).toLowerCase() + first.reason.slice(1) + ".";
  }

  const nb = document.createElement("button");
  nb.type = "button";
  nb.className = "chip new";
  nb.textContent = "+ Nueva categoría";
  nb.addEventListener("click", () => { if (!locked) { $("new").hidden = false; $("name").focus(); } });
  chips.append(nb);

  const sel = $("parent");
  sel.replaceChildren(new Option("Sin categoría padre", ""));
  for (const p of data.parents) sel.append(new Option("Dentro de " + p, p));
  if (data.options.length === 0) { $("new").hidden = false; }
}

$("new").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (locked) return;
  const name = $("name").value.trim();
  if (!name) return;
  $("create").disabled = true;
  $("error").hidden = true;
  try {
    const res = await app.callServerTool({
      name: "create_category",
      arguments: { kind: data.kind, name, ...($("parent").value ? { parent: $("parent").value } : {}) },
    });
    const out = JSON.parse(res.content?.[0]?.text ?? "{}");
    if (!out.ok) throw new Error(out.error || "No se pudo crear la categoría.");
    await choose(out.path, null, true);
  } catch (err) {
    $("error").hidden = false;
    $("error").textContent = err.message || String(err);
    $("create").disabled = false;
  }
});

app.ontoolresult = ({ content }) => {
  try { render(JSON.parse(content?.[0]?.text ?? "{}")); } catch { $("sub").textContent = "No pude leer las opciones."; }
};
app.onhostcontextchanged = (ctx) => applyHost(ctx);

await app.connect();
applyHost(app.getHostContext());
</script>
</body>
</html>`
