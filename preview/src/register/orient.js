/* View-only operation "orient": moves the whole model into a new coordinate frame.
   params.matrix = 16 numbers, column-major (same layout as body.matrix), applied to every body:
   new body.matrix = matrix * old body.matrix.
   Because the frame lives in the body matrices, measuring, sections, highlights and the GLB/STL/OBJ
   exports all see the new orientation. The original STEP/IGES file is never touched, and Ctrl+Z undoes it. */
import { registry } from "../core/registry.js";
import { multiply } from "../core/math.js";

const isMatrix = (m) =>
  Array.isArray(m) && m.length === 16 && m.every(Number.isFinite);

registry.operations.register({
  id: "orient",
  group: "orient",
  hidden: true, // not a tool of the edit dock
  label: { de: "Modell ausrichten", en: "Orient model" },
  description: {
    de: "Verschiebt und dreht das ganze Modell in ein neues Koordinatensystem.",
    en: "Moves and rotates the whole model into a new coordinate frame.",
  },
  icon: "align",
  selection: { bodies: [0, 0], faces: [0, 0] },
  params: [],
  apply(ctx, op) {
    const m = op.params.matrix;
    if (!isMatrix(m))
      ctx.fail("op.param", { name: "matrix", reason: "braucht 16 Zahlen" });
    for (const b of ctx.bodies())
      ctx.update(b.id, { matrix: multiply(m, b.matrix) });
  },
});
