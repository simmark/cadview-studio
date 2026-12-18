/* CADVIEW "Ausrichten" / "Orient" (preview channel, viewer edition).

   Turns the whole model into a new coordinate frame, without any numbers to type:
     - floor     click a planar face = bottom (optional second face = front)
     - plane3    click three points = bottom plane (for meshes such as STL, which have no planar faces)
     - frame     click a corner = origin, then edges/faces = X, Y (optional Z)
   plus quick turns (90 deg about X/Y/Z, flip top/bottom, centre on origin) and an orbit-mode switch.

   The result is applied as the engine operation "orient" (src/register/orient.js), so measuring, sections and the
   GLB/STL/OBJ exports see the new frame. The original file stays untouched and Ctrl+Z undoes every step.
   Readable source file; hooks into the minified build are listed in docs/PREVIEW-FREE-ORBIT-ORIENT.md. */
import * as THREE from "three";
import { h, toast } from "./dom.js";
import { icon } from "./icons.js";
import { L, getLang } from "./i18n.js";
import { toleranceFor } from "../../../src/viewer/picking.js";
import * as A from "./app.js";
import * as P from "./panels.js";

const tx = (de, en) => (getLang() === "en" ? en : de);
const AX = { x: 0xd0453a, y: 0x3a9d5d, z: 0x3a6fd0 };
const css = (hex) => "#" + hex.toString(16).padStart(6, "0");
const TOOLS = [
  { id: "floor", icon: "face", de: "Boden-Fläche", en: "Floor face" },
  { id: "plane3", icon: "point", de: "3 Punkte", en: "3 points" },
  { id: "frame", icon: "center", de: "Ursprung + Achsen", en: "Origin + axes" },
];

/* ---------- state ---------- */
function S(app) {
  return (app.orient ??= {
    tool: "floor",
    floor: { face: null, front: null },
    pts: [],
    frame: { origin: null, x: null, y: null, z: null },
    flip: { x: !1, y: !1, z: !1 },
    center: !0,
    objs: [],
  });
}
function resetPicks(st) {
  st.floor = { face: null, front: null };
  st.pts = [];
  st.frame = { origin: null, x: null, y: null, z: null };
  st.flip = { x: !1, y: !1, z: !1 };
}
function initOrient(app) {
  S(app);
  app.engine.on("change", ({ reason }) => {
    if (reason === "open") {
      resetPicks(S(app));
      drawPreview(app);
    }
  });
  addEventListener("keydown", (e) => {
    if (app.mode !== "orient" || e.key !== "Escape") return;
    if (e.target.closest?.("input, select, textarea, dialog[open]")) return;
    resetPicks(S(app));
    refresh(app);
  });
}
function onMode(app, mode) {
  const st = S(app);
  resetPicks(st);
  mode === "orient" && !st.tool && (st.tool = "floor");
  drawPreview(app);
}
function refresh(app) {
  drawPreview(app);
  A.updateHighlights();
  P.renderInspector(app);
  P.renderDock(app);
}
function setTool(app, id) {
  const st = S(app);
  st.tool = id;
  resetPicks(st);
  refresh(app);
}

/* ---------- geometry helpers (all in current world frame = body.matrix) ---------- */
const bodyM = (app, id) => {
  const b = app.engine.body(id);
  return b && !b.removed ? { b, m: new THREE.Matrix4().fromArray(b.matrix) } : null;
};
function pointW(app, ref) {
  const bm = bodyM(app, ref.body);
  return bm ? new THREE.Vector3(...ref.local).applyMatrix4(bm.m) : null;
}
function faceW(app, ref) {
  const bm = bodyM(app, ref.body),
    f = bm?.b.geom.faces[ref.face];
  if (!f) return null;
  const centroid = new THREE.Vector3(...f.centroid).applyMatrix4(bm.m);
  if (f.type === "plane" && f.normal)
    return { type: "plane", centroid, dir: new THREE.Vector3(...f.normal).transformDirection(bm.m) };
  if (f.type === "cylinder" && f.axis)
    return { type: "cylinder", centroid, dir: new THREE.Vector3(...f.axis).transformDirection(bm.m) };
  return { type: f.type, centroid, dir: null };
}
/** Direction of an edge or face reference; edges point away from the origin O. */
function axisW(app, ref, O) {
  const bm = bodyM(app, ref.body);
  if (!bm) return null;
  if (ref.edge !== undefined && ref.edge !== null) {
    const e = bm.b.geom.edges[ref.edge];
    if (!e) return null;
    if (e.type === "line") {
      const s = new THREE.Vector3(...e.start).applyMatrix4(bm.m),
        en = new THREE.Vector3(...e.end).applyMatrix4(bm.m),
        d = en.clone().sub(s);
      if (d.lengthSq() < 1e-18) return null;
      d.normalize();
      if (O && d.dot(s.add(en).multiplyScalar(0.5).sub(O)) < 0) d.negate();
      return d;
    }
    if ((e.type === "circle" || e.type === "arc") && e.normal)
      return new THREE.Vector3(...e.normal).transformDirection(bm.m);
    return null;
  }
  return faceW(app, ref)?.dir ?? null;
}
function modelBox(app, pre = new THREE.Matrix4()) {
  const box = new THREE.Box3(),
    hidden = app.hidden ?? new Set();
  let bodies = app.engine.bodies().filter((b) => !hidden.has(b.id));
  bodies.length || (bodies = app.engine.bodies());
  for (const b of bodies) {
    const m = new THREE.Matrix4().multiplyMatrices(pre, new THREE.Matrix4().fromArray(b.matrix)).elements,
      p = b.geom.mesh.positions;
    let x0 = 1 / 0, y0 = 1 / 0, z0 = 1 / 0, x1 = -1 / 0, y1 = -1 / 0, z1 = -1 / 0;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2],
        X = m[0] * x + m[4] * y + m[8] * z + m[12],
        Y = m[1] * x + m[5] * y + m[9] * z + m[13],
        Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      X < x0 && (x0 = X); X > x1 && (x1 = X);
      Y < y0 && (y0 = Y); Y > y1 && (y1 = Y);
      Z < z0 && (z0 = Z); Z > z1 && (z1 = Z);
    }
    x0 <= x1 && box.expandByPoint(new THREE.Vector3(x0, y0, z0)).expandByPoint(new THREE.Vector3(x1, y1, z1));
  }
  return box;
}
/** Rotation that puts the bottom (outward normal `down`) at -Z; optional `front` = outward normal that should face -Y. */
function floorRotation(down, front) {
  const up = down.clone().normalize().negate(),
    q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(0, 0, 1));
  let R = new THREE.Matrix4().makeRotationFromQuaternion(q);
  if (front) {
    const nf = front.clone().transformDirection(R);
    if (Math.hypot(nf.x, nf.y) < 0.05)
      return { error: tx("Die Vorderseite liegt parallel zum Boden.", "The front face is parallel to the floor.") };
    R = new THREE.Matrix4().makeRotationZ(-Math.PI / 2 - Math.atan2(nf.y, nf.x)).multiply(R);
  }
  return { R };
}
/** Adds the shift: floor plane to z = 0, and either the model's XY centre or the picked point to the origin. */
function floorMatrix(app, R, point, center) {
  const pr = point.clone().applyMatrix4(R);
  let t;
  if (center) {
    const box = modelBox(app, R);
    t = new THREE.Vector3(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -pr.z);
  } else t = pr.clone().negate();
  return new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(R);
}

/** Everything the current picks allow. `make()` builds the final matrix (kept lazy: the floor tools scan all vertices). */
function plan(app) {
  const st = S(app),
    box = app.viewport.sync.bounds(),
    L0 = box.isEmpty() ? 50 : box.getSize(new THREE.Vector3()).length() * 0.22;
  if (st.tool === "floor") {
    const f = st.floor.face && faceW(app, st.floor.face);
    if (!f) return { ready: !1 };
    if (f.type !== "plane")
      return { ready: !1, error: tx("Der Boden muss eine ebene Fläche sein.", "The floor must be a planar face.") };
    const fr = st.floor.front && faceW(app, st.floor.front);
    if (st.floor.front && (!fr || fr.type !== "plane"))
      return { ready: !1, error: tx("Die Vorderseite muss eine ebene Fläche sein.", "The front must be a planar face.") };
    const lines = [{ a: f.centroid, d: f.dir, c: AX.x }, ...(fr ? [{ a: fr.centroid, d: fr.dir, c: AX.y }] : [])],
      rot = floorRotation(f.dir, fr?.dir ?? null);
    return rot.error
      ? { ready: !1, error: rot.error, lines }
      : { ready: !0, make: () => floorMatrix(app, rot.R, f.centroid, st.center), label: tx("Fläche als Boden", "Face as floor"), lines, dots: [f.centroid] };
  }
  if (st.tool === "plane3") {
    const p = st.pts.map((r) => pointW(app, r)).filter(Boolean);
    if (p.length < 3) return { ready: !1, dots: p };
    const n = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])),
      scale = Math.max(p[0].distanceTo(p[1]), p[0].distanceTo(p[2]), 1e-9);
    if (n.length() < 1e-6 * scale * scale)
      return { ready: !1, dots: p, error: tx("Die drei Punkte liegen auf einer Geraden.", "The three points are collinear.") };
    n.normalize();
    // the bottom is the side away from the model: outward normal points away from the model's centre
    const down = n.dot(box.getCenter(new THREE.Vector3()).sub(p[0])) > 0 ? n.negate() : n,
      cen = p[0].clone().add(p[1]).add(p[2]).multiplyScalar(1 / 3),
      rot = floorRotation(down, null);
    return { ready: !0, make: () => floorMatrix(app, rot.R, cen, st.center), label: tx("3 Punkte als Boden", "3 points as floor"), dots: p, lines: [{ a: cen, d: down, c: AX.x }] };
  }
  /* frame: right-handed, Z = X x Y. Flipping X or Y reverses that axis; a picked Z decides which side Y points to. */
  const fr = st.frame,
    O = fr.origin && pointW(app, fr.origin);
  if (!O) return { ready: !1 };
  const out = { ready: !1, dots: [O], lines: [], info: [] },
    raw = (k) => (fr[k] ? axisW(app, fr[k], O) : null),
    xr = raw("x");
  if (!xr) return out;
  const X = xr.clone();
  st.flip.x && X.negate();
  out.lines.push({ a: O, d: X, c: AX.x, len: L0 });
  const yr = raw("y");
  if (!yr) return out;
  const Y = yr.clone().addScaledVector(X, -yr.dot(X));
  if (Y.length() < 0.05) {
    out.error = tx("Die Y-Achse liegt (fast) parallel zu X.", "The Y axis is (almost) parallel to X.");
    return out;
  }
  Y.normalize();
  const ang = (Math.acos(Math.min(1, Math.abs(yr.dot(X)))) * 180) / Math.PI;
  out.info.push(`${tx("Winkel X–Y", "Angle X–Y")}: ${ang.toFixed(2)}°${Math.abs(ang - 90) > 0.5 ? tx(" – Y wird senkrecht zu X gerichtet", " – Y is made perpendicular to X") : ""}`);
  const zr = raw("z");
  if (zr ? new THREE.Vector3().crossVectors(X, Y).dot(zr) < 0 : st.flip.y) Y.negate();
  const Z = new THREE.Vector3().crossVectors(X, Y).normalize(),
    R = new THREE.Matrix4().makeBasis(X, Y, Z).transpose(),
    M = R.multiply(new THREE.Matrix4().makeTranslation(-O.x, -O.y, -O.z));
  out.lines = [X, Y, Z].map((d, i) => ({ a: O, d, c: [AX.x, AX.y, AX.z][i], len: L0 }));
  return Object.assign(out, { ready: !0, make: () => M, label: tx("Ursprung und Achsen", "Origin and axes") });
}

/* ---------- picking ---------- */
function need(st) {
  return st.tool === "floor" ? "face" : st.tool === "plane3" ? "point" : st.frame.origin ? "axis" : "point";
}
function candidate(app, e) {
  const vp = app.viewport,
    tolr = toleranceFor(e.pointerType),
    hit = vp.picker.hit(e.clientX, e.clientY);
  vp.clearMarkers();
  if (!hit) return null;
  const n = need(S(app));
  if (n === "point") {
    const p = vp.picker.snap(hit, e.clientX, e.clientY, { px: tolr.snap, allowSurface: !1 });
    if (!p) return null;
    vp.marker(p.world, { size: 5, color: vp.theme.measure });
    return { kind: "point", body: p.body, local: p.local, world: p.world.toArray(), snap: p.snap };
  }
  if (n === "axis") {
    const edge = vp.picker.edgeNear(hit, e.clientX, e.clientY, tolr.edge);
    if (edge) return { kind: "edge", body: hit.bodyId, edge: edge.edge };
  }
  return hit.face >= 0 ? { kind: "face", body: hit.bodyId, face: hit.face, at: hit.point.toArray() } : null;
}
const sameRef = (a, b) => a && b && a.body === b.body && a.face === b.face && a.edge === b.edge;
function commit(app, c) {
  if (!c) return;
  const st = S(app),
    ref = { body: c.body, face: c.kind === "face" ? c.face : undefined, edge: c.kind === "edge" ? c.edge : undefined };
  if (st.tool === "floor") {
    if (c.kind !== "face") return;
    const f = faceW(app, ref);
    if (f?.type !== "plane")
      return toast(
        tx("Bitte eine ebene Fläche wählen. Bei Netzdateien (STL, GLB, OBJ) hilft «3 Punkte».", "Please pick a planar face. For mesh files (STL, GLB, OBJ) use “3 points”."),
      );
    if (!st.floor.face || st.floor.front) st.floor = { face: ref, front: null };
    else if (!sameRef(ref, st.floor.face)) st.floor.front = ref;
  } else if (st.tool === "plane3") {
    if (c.kind !== "point") return;
    st.pts.length >= 3 && (st.pts = []);
    st.pts.push({ body: c.body, local: c.local });
  } else {
    if (!st.frame.origin) {
      if (c.kind !== "point") return;
      st.frame.origin = { body: c.body, local: c.local };
    } else {
      const O = pointW(app, st.frame.origin);
      if (!axisW(app, ref, O))
        return toast(
          tx("Diese Kante hat keine eindeutige Richtung. Gerade Kante, Kreis oder ebene Fläche wählen.", "This edge has no clear direction. Pick a straight edge, a circle or a planar face."),
        );
      const f = st.frame;
      f.x && f.y && f.z && (f.x = f.y = f.z = null);
      !f.x ? (f.x = ref) : !f.y ? (f.y = ref) : (f.z = ref);
    }
  }
  refresh(app);
}
function highlightItems(app) {
  if (app.mode !== "orient") return [];
  const st = S(app),
    out = [],
    add = (r, style) => r && out.push({ bodyId: r.body, face: r.face ?? null, edge: r.edge ?? null, style });
  if (st.tool === "floor") (add(st.floor.face, "select"), add(st.floor.front, "measure"));
  if (st.tool === "frame") (add(st.frame.x, "warn"), add(st.frame.y, "measure"), add(st.frame.z, "select"));
  return out;
}

/* ---------- preview (3D) ---------- */
function drawPreview(app) {
  const st = S(app),
    vp = app.viewport;
  for (const o of st.objs) (o.removeFromParent(), o.geometry?.dispose(), o.material?.dispose());
  st.objs = [];
  if (app.mode !== "orient" || !app.engine.document) return void vp.requestRender();
  const p = plan(app),
    box = vp.sync.bounds(),
    L0 = box.isEmpty() ? 50 : box.getSize(new THREE.Vector3()).length() * 0.22,
    add = (o) => (vp.overlays.group.add(o), st.objs.push(o));
  for (const l of p.lines ?? []) {
    const b = l.a.clone().addScaledVector(l.d, l.len ?? L0),
      ln = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([l.a, b]),
        new THREE.LineBasicMaterial({ color: l.c, depthTest: !1, transparent: !0, opacity: 0.95 }),
      );
    ((ln.renderOrder = 17), (ln.raycast = () => {}), add(ln));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: l.c, depthTest: !1 }));
    (tip.position.copy(b), (tip.userData.pixelSize = 4), (tip.renderOrder = 18), (tip.raycast = () => {}), add(tip));
  }
  for (const d of p.dots ?? []) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: vp.theme.accent, depthTest: !1 }));
    (m.position.copy(d), (m.userData.pixelSize = 6), (m.renderOrder = 18), (m.raycast = () => {}), add(m));
  }
  vp.requestRender();
}

/* ---------- applying ---------- */
async function apply(app, M, label) {
  const r = await app.engine.run("orient", { params: { matrix: M.toArray() }, label });
  if (!r.ok) {
    toast(L(r.diagnostics[0]), { error: !0 });
    return !1;
  }
  resetPicks(S(app));
  A.setSectionAxis(null);
  A.resetMeasure();
  app.viewport.setView("iso");
  refresh(app);
  toast(tx("Ausgerichtet. Strg+Z macht es rückgängig.", "Oriented. Ctrl+Z undoes it."));
  return !0;
}
const applyPlan = (app) => {
  const p = plan(app);
  return p.ready ? apply(app, p.make(), p.label) : toast(p.error ?? tx("Noch nicht vollständig.", "Not complete yet."));
};
const turn = (app, axis, deg) =>
  apply(
    app,
    new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0), (deg * Math.PI) / 180),
    `${tx("Um", "About")} ${axis.toUpperCase()} ${deg > 0 ? "+" : ""}${deg}°`,
  );
const centerOnOrigin = (app) => {
  const b = modelBox(app);
  return b.isEmpty() ? null : apply(app, new THREE.Matrix4().makeTranslation(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -b.min.z), tx("Auf Boden setzen", "Set on floor"));
};
async function resetOrientation(app) {
  const e = app.engine;
  for (let i = 0; i < 100 && e.operations.some((o) => o.type === "orient" && o.applied); i++) {
    const before = e.cursor;
    await e.undo();
    if (e.cursor === before) break;
  }
  resetPicks(S(app));
  app.viewport.setView("iso");
  refresh(app);
}

/* ---------- UI ---------- */
function renderDock(app, dock) {
  const st = S(app),
    btn = (ic, label, on, onclick, title) =>
      h("button.btn", { "aria-pressed": on === null ? null : String(!!on), title: title ?? label, onclick, html: `${icon(ic)}<span class="lbl">${label}</span>` });
  for (const t of TOOLS) dock.append(btn(t.icon, tx(t.de, t.en), st.tool === t.id, () => setTool(app, t.id)));
  dock.append(
    h("span.sep"),
    btn("undo", tx("Zurücksetzen", "Reset"), null, () => resetOrientation(app), tx("Ausrichtung auf den Originalzustand zurücksetzen", "Reset to the original orientation")),
  );
}
function orbitButton(app, compact) {
  const nav = app.viewport.nav,
    free = nav.orbitMode !== "turntable",
    label = free ? tx("Drehen: frei", "Orbit: free") : tx("Drehen: Drehtisch", "Orbit: turntable");
  return h("button.btn" + (compact ? ".tall" : ".icon"), {
    title: label + tx(" (Klick wechselt)", " (click to switch)") + "\n" + (free ? tx("Frei: unbegrenzt in alle Richtungen, kein Anschlag", "Free: unlimited in every direction, no stop") : tx("Drehtisch: Z bleibt oben, Anschlag an den Polen", "Turntable: Z stays up, stops at the poles")),
    "aria-label": label,
    "aria-pressed": String(free),
    onclick: () => {
      nav.setOrbitMode(free ? "turntable" : "free");
      P.renderViewbar(app);
    },
    html: `${icon("rotate3d")}${compact ? `<span class="lbl">${label}</span>` : ""}`,
  });
}
function instruction(app) {
  const st = S(app),
    f = st.frame;
  if (st.tool === "floor")
    return !st.floor.face
      ? tx("Klicke die ebene Fläche an, auf der das Teil stehen soll (Boden).", "Click the planar face the part should stand on (floor).")
      : !st.floor.front
        ? tx("Optional: Fläche anklicken, die nach vorne zeigen soll. Oder gleich anwenden.", "Optional: click the face that should point to the front. Or apply right away.")
        : tx("Bereit. Ein weiterer Klick beginnt neu.", "Ready. Another click starts over.");
  if (st.tool === "plane3")
    return st.pts.length < 3
      ? tx(`Punkt ${st.pts.length + 1} von 3 anklicken (Ecken, Mitten, Kreismittelpunkte rasten ein). Das Modell liegt dann über der Ebene.`, `Click point ${st.pts.length + 1} of 3 (corners, midpoints and circle centres snap). The model will sit above the plane.`)
      : tx("Bereit. Ein weiterer Klick beginnt neu.", "Ready. Another click starts over.");
  return !f.origin
    ? tx("Klicke eine Ecke oder einen Punkt an, der der Ursprung werden soll.", "Click a corner or point that should become the origin.")
    : !f.x
      ? tx("Kante (oder ebene Fläche) für die X-Achse anklicken. Sie zeigt vom Ursprung weg.", "Click an edge (or planar face) for the X axis. It points away from the origin.")
      : !f.y
        ? tx("Kante (oder Fläche) für die Y-Achse anklicken. Y wird senkrecht zu X gerichtet.", "Click an edge (or face) for the Y axis. Y is made perpendicular to X.")
        : !f.z
          ? tx("Fertig. Optional eine Kante für Z anklicken: sie legt fest, auf welche Seite Y zeigt.", "Done. Optionally click an edge for Z: it decides which side Y points to.")
          : tx("Bereit. Ein weiterer Klick beginnt die Achsen neu.", "Ready. Another click restarts the axes.");
}
function describeRef(app, r) {
  if (!r) return "";
  const bm = bodyM(app, r.body);
  if (!bm) return "?";
  if (r.local) return pointW(app, r).toArray().map((v) => v.toFixed(2)).join(" ; ");
  if (r.edge !== undefined && r.edge !== null) {
    const e = bm.b.geom.edges[r.edge];
    return `${tx("Kante", "Edge")} ${r.edge}${e?.type === "line" ? "" : " · " + (e?.type ?? "")}`;
  }
  const f = bm.b.geom.faces[r.face];
  return `${tx("Fläche", "Face")} ${r.face}${f?.type === "plane" ? "" : " · " + (f?.type ?? "")}`;
}
function inspector(app, body) {
  const st = S(app),
    tool = TOOLS.find((x) => x.id === st.tool),
    p = plan(app),
    row = (label, value, { dot, next, clear } = {}) =>
      h(
        "div.orient-row" + (next ? ".next" : ""),
        {},
        dot ? h("span.orient-dot", { style: { background: css(dot) } }) : h("span.orient-dot.none"),
        h("span.orient-lbl", {}, label),
        h("span.orient-val", { title: value ?? "" }, value || "–"),
        clear && value
          ? h("button.btn.icon.small", { title: tx("Entfernen", "Remove"), "aria-label": tx("Entfernen", "Remove"), onclick: clear, html: icon("close") })
          : h("span"),
      ),
    f = st.frame;
  body.append(h("p.orient-lead", {}, instruction(app)));
  if (st.tool === "floor")
    body.append(
      row(tx("Boden", "Floor"), describeRef(app, st.floor.face), { dot: AX.x, next: !st.floor.face, clear: () => ((st.floor = { face: null, front: null }), refresh(app)) }),
      row(tx("Vorne (optional)", "Front (optional)"), describeRef(app, st.floor.front), { dot: AX.y, next: !!st.floor.face && !st.floor.front, clear: () => ((st.floor.front = null), refresh(app)) }),
    );
  if (st.tool === "plane3")
    for (let i = 0; i < 3; i++)
      body.append(row(`${tx("Punkt", "Point")} ${i + 1}`, describeRef(app, st.pts[i]), { next: st.pts.length === i, clear: () => (st.pts.splice(i), refresh(app)) }));
  if (st.tool === "frame") {
    const clr = (k) => () => {
      const order = ["x", "y", "z"];
      for (const o of order.slice(order.indexOf(k))) f[o] = null;
      refresh(app);
    };
    body.append(
      row(tx("Ursprung", "Origin"), describeRef(app, f.origin), { next: !f.origin, clear: () => ((st.frame = { origin: null, x: null, y: null, z: null }), refresh(app)) }),
      row("X", describeRef(app, f.x), { dot: AX.x, next: !!f.origin && !f.x, clear: clr("x") }),
      row("Y", describeRef(app, f.y), { dot: AX.y, next: !!f.x && !f.y, clear: clr("y") }),
      row(tx("Z (optional)", "Z (optional)"), describeRef(app, f.z), { dot: AX.z, next: !!f.y && !f.z, clear: clr("z") }),
    );
    if (f.x) {
      const flipBtn = (k, off) =>
        h("button.btn.small.line", {
          "aria-pressed": String(st.flip[k]),
          disabled: off,
          title: tx(`Richtung von ${k.toUpperCase()} umkehren`, `Reverse ${k.toUpperCase()}`),
          onclick: () => ((st.flip[k] = !st.flip[k]), refresh(app)),
        }, `${k.toUpperCase()} ⇄`);
      body.append(h("div.orient-actions", {}, tx("Umkehren:", "Reverse:"), flipBtn("x", !1), flipBtn("y", !!f.z || !f.y)));
    }
  }
  for (const line of p.info ?? []) body.append(h("p.orient-info", {}, line));
  p.error && body.append(h("p.orient-error", {}, p.error));
  if (st.tool !== "frame")
    body.append(
      h("label.switch", { style: { marginTop: "12px" } }, tx("Mittig auf den Ursprung setzen", "Centre on the origin"), h("input", { type: "checkbox", checked: st.center, onchange: (e) => ((st.center = e.target.checked), refresh(app)) })),
    );
  body.append(
    h("div.orient-actions", {}, h("button.btn.primary", { disabled: !p.ready, onclick: () => applyPlan(app), html: `${icon("check")}<span>${tx("Anwenden", "Apply")}</span>` })),
  );
  body.append(h("div.orient-sub", {}, tx("Schnell drehen", "Quick turns")));
  const grid = h("div.orient-grid");
  for (const a of ["x", "y", "z"])
    for (const d of [-90, 90]) grid.append(h("button.btn.small.line", { onclick: () => turn(app, a, d), title: `${tx("Um", "About")} ${a.toUpperCase()} ${d > 0 ? "+" : ""}${d}°` }, `${a.toUpperCase()} ${d > 0 ? "+" : "−"}90°`));
  grid.append(
    h("button.btn.small.line", { onclick: () => turn(app, "x", 180), title: tx("Oben und unten tauschen", "Swap top and bottom") }, tx("Oben ↔ Unten", "Flip top/bottom")),
    h("button.btn.small.line", { onclick: () => centerOnOrigin(app), title: tx("Auf den Boden setzen und mittig auf den Ursprung", "Set on the floor and centre on the origin") }, tx("Zentrieren", "Centre")),
  );
  body.append(grid);
  body.append(
    h("div.note.info", {}, tx(
      "Das Ausrichten verschiebt das Modell in der Ansicht und in den Exporten GLB, STL und OBJ. Die Originaldatei bleibt unverändert. Strg+Z macht jeden Schritt rückgängig, «Zurücksetzen» alle.",
      "Orienting moves the model in the view and in the GLB, STL and OBJ exports. The original file is unchanged. Ctrl+Z undoes a step, “Reset” undoes all.",
    )),
  );
  return `${tx("Ausrichten", "Orient")} · ${tx(tool.de, tool.en)}`;
}

/** The "edited" tags only mean real geometry edits; orienting alone is not shown as an edit. */
const showEdited = (app) => app.engine.operations.some((o) => o.applied && o.type !== "orient");

export { candidate, commit, highlightItems, initOrient, inspector, onMode, orbitButton, renderDock, showEdited };
