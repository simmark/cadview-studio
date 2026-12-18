#!/usr/bin/env node
/* Hooks the readable modules apps/cadview/js/orient.js, src/register/orient.js and src/viewer/navigation.js into a
   minified CADVIEW viewer build. Idempotent; every anchor must match exactly once, otherwise the script stops
   without writing. Usage: node tools/preview-orient-hooks.mjs [buildDir=preview]
   Details: docs/PREVIEW-FREE-ORBIT-ORIENT.md */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? "preview";
const FILES = {
  "apps/cadview/js/app.js": [
    ['import*as THREE from"three";', 'import*as THREE from"three";import*as Orient from"./orient.js";'],
    ["function candidate(e){", 'function candidate(e){if(app.mode==="orient")return Orient.candidate(app,e);'],
    ["async function commitPick(c,e){", 'async function commitPick(c,e){if(app.mode==="orient")return Orient.commit(app,c);'],
    ['mode==="measure"&&(app.selection=[]),', 'mode==="measure"&&(app.selection=[]),Orient.onMode(app,mode),'],
    ["app.viewport.setHighlights(items)", "items.push(...Orient.highlightItems(app)),app.viewport.setHighlights(items)"],
    ["wireKeys(),wireFiles(),renderAll()", "wireKeys(),Orient.initOrient(app),wireFiles(),renderAll()"],
  ],
  "apps/cadview/js/panels.js": [
    ['import{registry,VERSION}from"../../../src/api.js";', 'import{registry,VERSION}from"../../../src/api.js";import*as Orient from"./orient.js";'],
    ['["section","section"],', '["section","section"],["orient","align"],'],
    ["requestAnimationFrame(()=>{dock.dataset.scroll=", 'app.mode==="orient"&&Orient.renderDock(app,dock),requestAnimationFrame(()=>{dock.dataset.scroll='],
    ['app.mode==="edit"&&(title=editInspector(app,body))', 'app.mode==="orient"&&(title=Orient.inspector(app,body)),app.mode==="edit"&&(title=editInspector(app,body))'],
    ["for(const d of registry.operations.list())", "for(const d of registry.operations.list().filter(x=>!x.hidden))"],
    ["bar.append(...[fit,gyro,full,more].filter(Boolean))", "bar.append(...[fit,Orient.orbitButton(app,!0),gyro,full,more].filter(Boolean))"],
    ["...[fit,...toggles.map(", "...[fit,Orient.orbitButton(app,!1),...toggles.map("],
    ["app.engine.cursor>0&&chip.append(", "app.engine.cursor>0&&Orient.showEdited(app)&&chip.append("],
    ['b.edited?h("span.tag",{},t("edited")):null', 'b.edited&&Orient.showEdited(app)?h("span.tag",{},t("edited")):null'],
    ['b.edited?h("span.badge.beta",{},t("edited")):null', 'b.edited&&Orient.showEdited(app)?h("span.badge.beta",{},t("edited")):null'],
  ],
  "apps/cadview/js/edition.js": [['modes:["view","measure","section"],brep:!1', 'modes:["view","measure","section","orient"],brep:!1']],
  "apps/cadview/js/i18n.js": [
    ['"mode.section":"Schnitt",', '"mode.section":"Schnitt","mode.orient":"Ausrichten","tip.orient":"Boden-Fläche, 3 Punkte oder Ursprung + Achsen anklicken",'],
    ['"mode.section":"Section",', '"mode.section":"Section","mode.orient":"Orient","tip.orient":"Click floor face, 3 points or origin + axes",'],
  ],
  "src/register/view.js": [['import"../formats/nexf/register.js";', 'import"../formats/nexf/register.js";import"./orient.js";']],
};
const CSS = `
/* Ausrichten / Orient */
.orient-lead{margin:0 0 10px;font-size:13px;line-height:1.45}
.orient-row{display:grid;grid-template-columns:12px minmax(0,96px) minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--sl-line,#cfcfcf);font-size:12.5px}
.orient-row.next .orient-lbl{font-weight:600}
.orient-row.next{background:color-mix(in srgb,var(--sl-accent,#BB5031) 8%,transparent)}
.orient-lbl{opacity:.8}
.orient-val{font-family:var(--sl-font-mono,monospace);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.orient-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
.orient-dot.none{background:transparent}
.orient-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:12px;font-size:12.5px}
.orient-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:6px}
.orient-sub{margin:18px 0 2px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.7}
.orient-info{margin:8px 0 0;font-size:12.5px;opacity:.85}
.orient-error{margin:8px 0 0;font-size:12.5px;color:#d0453a}
`;
const MARK = "/* Ausrichten / Orient */";

const patched = [];
for (const [rel, edits] of Object.entries(FILES)) {
  const path = join(dir, rel);
  let text = readFileSync(path, "utf8"),
    changed = !1;
  for (const [from, to] of edits) {
    if (text.includes(to)) continue; // already applied
    const n = text.split(from).length - 1;
    if (n !== 1) throw new Error(`${rel}: anchor must occur exactly once, found ${n}: ${from.slice(0, 70)}`);
    text = text.replace(from, () => to);
    changed = !0;
  }
  changed && patched.push([path, text]);
}
const cssPath = join(dir, "apps/cadview/cadview.css");
let css = readFileSync(cssPath, "utf8");
css.includes(MARK) || patched.push([cssPath, css + CSS]);
for (const [path, text] of patched) writeFileSync(path, text);
console.log(patched.length ? `patched ${patched.length} file(s) in ${dir}/` : `nothing to do: hooks already in ${dir}/`);
