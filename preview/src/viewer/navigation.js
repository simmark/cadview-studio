/* CADVIEW navigation (preview channel): free trackball orbit + turntable orbit.
   Readable source; replaces the minified build file. See docs/PREVIEW-FREE-ORBIT-ORIENT.md. */
import * as THREE from "three";
const VIEWS = {
  iso: { dir: [1, -1, 0.8], up: [0, 0, 1] },
  top: { dir: [0, 0, 1], up: [0, 1, 0] },
  bottom: { dir: [0, 0, -1], up: [0, -1, 0] },
  front: { dir: [0, -1, 0], up: [0, 0, 1] },
  back: { dir: [0, 1, 0], up: [0, 0, 1] },
  right: { dir: [1, 0, 0], up: [0, 0, 1] },
  left: { dir: [-1, 0, 0], up: [0, 0, 1] },
};
const ORBIT_KEY = "cv-orbit-mode";
function readOrbitMode() {
  try {
    return localStorage.getItem(ORBIT_KEY) === "turntable" ? "turntable" : "free";
  } catch {
    return "free";
  }
}
class Navigation {
  constructor({ dom, onChange, pickPoint }) {
    ((this.dom = dom),
      (this.onChange = onChange),
      (this.pickPoint = pickPoint),
      (this.persp = new THREE.PerspectiveCamera(35, 1, 0.01, 1e7)),
      (this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e7, 1e7)),
      (this.camera = this.persp),
      (this.target = new THREE.Vector3()),
      (this.distance = 200),
      (this.dir = new THREE.Vector3(1, -1, 0.8).normalize()),
      (this.up = new THREE.Vector3(0, 0, 1)),
      (this.aspect = 1),
      (this.anim = null),
      (this.enabled = !0),
      (this.pointerCount = 0),
      (this.claims = []),
      (this.sceneSphere = null),
      (this.orbitMode = readOrbitMode()),
      this.#bind(),
      this.update());
  }
  get isOrtho() {
    return this.camera === this.ortho;
  }
  /** "free": trackball, turns without any pole limit, any orientation is reachable.
   *  "turntable": Z stays up, vertical turning stops shortly before the poles (old behaviour). */
  setOrbitMode(mode) {
    this.orbitMode = mode === "turntable" ? "turntable" : "free";
    try {
      localStorage.setItem(ORBIT_KEY, this.orbitMode);
    } catch {}
    this.orbitMode === "turntable" && this.levelHorizon();
  }
  /** Rolls the view back so that world Z points up on the screen again (used when going back to turntable). */
  levelHorizon(animate = !0) {
    if (Math.abs(this.dir.z) > 0.999) return;
    const up = new THREE.Vector3(0, 0, 1);
    up.addScaledVector(this.dir, -up.dot(this.dir)).normalize();
    this.animateTo(
      { target: this.target, distance: this.distance, dir: this.dir, up },
      animate,
    );
  }
  setProjection(ortho) {
    ((this.camera = ortho ? this.ortho : this.persp), this.update());
  }
  resize(w, h) {
    ((this.aspect = w / Math.max(h, 1)),
      (this.width = w),
      (this.height = h),
      this.update());
  }
  update() {
    const pos = this.target.clone().addScaledVector(this.dir, this.distance);
    for (const cam of [this.persp, this.ortho])
      (cam.position.copy(pos), cam.up.copy(this.up), cam.lookAt(this.target));
    this.persp.aspect = this.aspect;
    let near = Math.max(this.distance / 1e3, 1e-4),
      far = this.distance * 1e3 + 1e4,
      oNear = -this.distance * 100 - 1e4,
      oFar = this.distance * 100 + 1e4;
    if (this.sceneSphere && this.sceneSphere.radius > 0) {
      const r = this.sceneSphere.radius * 1.8 + 0.001,
        dc = pos.distanceTo(this.sceneSphere.center);
      ((near = Math.max(dc - r, this.distance * 0.01, 1e-4)),
        (far = Math.max(dc + r, near * 2)),
        (oNear = dc - r),
        (oFar = dc + r));
    }
    ((this.persp.near = near), (this.persp.far = far));
    const halfH =
      this.distance * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
    (Object.assign(this.ortho, {
      left: -halfH * this.aspect,
      right: halfH * this.aspect,
      top: halfH,
      bottom: -halfH,
      near: oNear,
      far: oFar,
    }),
      this.persp.updateProjectionMatrix(),
      this.ortho.updateProjectionMatrix(),
      this.persp.updateMatrixWorld(),
      this.ortho.updateMatrixWorld(),
      this.onChange?.());
  }
  fit(box, { animate = !0, dir = null, up = null } = {}) {
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3()),
      dist =
        (((box.getSize(new THREE.Vector3()).length() / 2 || 1) /
          Math.sin(THREE.MathUtils.degToRad(this.persp.fov / 2))) *
          1.08) /
        Math.min(1, this.aspect > 1 ? 1 : this.aspect);
    this.animateTo(
      {
        target: center,
        distance: dist,
        dir: dir ?? this.dir,
        up: up ?? this.up,
      },
      animate,
    );
  }
  setView(name, box, animate = !0) {
    const v = VIEWS[name];
    if (!v) return;
    const dir = new THREE.Vector3(...v.dir).normalize(),
      up = new THREE.Vector3(...v.up);
    box && !box.isEmpty()
      ? this.fit(box, { animate, dir, up })
      : this.animateTo(
          { target: this.target, distance: this.distance, dir, up },
          animate,
        );
  }
  lookAlong(normal, point, animate = !0) {
    const dir = normal.clone().normalize();
    let up = new THREE.Vector3(0, 0, 1);
    (Math.abs(dir.dot(up)) > 0.95 && (up = new THREE.Vector3(0, 1, 0)),
      (up = up.sub(dir.clone().multiplyScalar(up.dot(dir))).normalize()),
      this.animateTo(
        { target: point, distance: this.distance, dir, up },
        animate,
      ));
  }
  animateTo(to, animate = !0) {
    const from = {
        target: this.target.clone(),
        distance: this.distance,
        dir: this.dir.clone(),
        up: this.up.clone(),
      },
      goal = {
        target: to.target.clone(),
        distance: to.distance,
        dir: to.dir.clone().normalize(),
        up: to.up.clone().normalize(),
      };
    if (!animate) {
      (Object.assign(this, {
        target: goal.target,
        distance: goal.distance,
        dir: goal.dir,
        up: goal.up,
      }),
        this.update());
      return;
    }
    const t0 = performance.now(),
      dur = 280,
      qFrom = basis(from.dir, from.up),
      qTo = basis(goal.dir, goal.up);
    cancelAnimationFrame(this.anim);
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / dur),
        e = 1 - Math.pow(1 - t, 3);
      (this.target.lerpVectors(from.target, goal.target, e),
        (this.distance =
          from.distance * Math.pow(goal.distance / from.distance, e)));
      const q = qFrom.clone().slerp(qTo, e);
      (this.dir.set(0, 0, 1).applyQuaternion(q),
        this.up.set(0, 1, 0).applyQuaternion(q),
        this.update(),
        t < 1 && (this.anim = requestAnimationFrame(step)));
    };
    this.anim = requestAnimationFrame(step);
  }
  #bind() {
    const el = this.dom,
      pointers = new Map();
    let mode = null,
      last = null,
      pinch = null,
      moved = 0;
    (el.addEventListener("contextmenu", (e) => e.preventDefault()),
      el.addEventListener("pointerdown", (e) => {
        if ((e.isPrimary && (this.claimedPointer = null), !!this.enabled)) {
          if (this.claims.some((fn) => fn(e))) {
            this.claimedPointer = e.pointerId;
            return;
          }
          if (
            (el.setPointerCapture?.(e.pointerId),
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }),
            (this.pointerCount = pointers.size),
            (moved = 0),
            pointers.size === 2)
          ) {
            ((mode = "pinch"), (pinch = this.#pinchState(pointers)));
            return;
          }
          if (
            ((mode =
              e.button === 2 || e.button === 1 || e.shiftKey ? "pan" : "orbit"),
            (last = { x: e.clientX, y: e.clientY }),
            mode === "orbit")
          ) {
            const p = this.pickPoint?.(e.clientX, e.clientY);
            this.pivot = p ?? null;
          }
        }
      }),
      el.addEventListener("pointermove", (e) => {
        if (!pointers.has(e.pointerId)) return;
        if (
          (pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }),
          !this.enabled)
        ) {
          ((mode = null), (last = null));
          return;
        }
        if (mode === "pinch" && pointers.size === 2) {
          const now = this.#pinchState(pointers);
          (this.#zoomAt(now.cx, now.cy, pinch.d / now.d),
            this.panPixels(now.cx - pinch.cx, now.cy - pinch.cy),
            (pinch = now),
            (moved += 3));
          return;
        }
        if (!last) return;
        const dx = e.clientX - last.x,
          dy = e.clientY - last.y;
        ((last = { x: e.clientX, y: e.clientY }),
          (moved += Math.abs(dx) + Math.abs(dy)),
          !(moved < (e.pointerType === "mouse" ? 3 : 8)) &&
            ((this.dragging = !0),
            mode === "orbit"
              ? this.orbitPixels(dx, dy)
              : mode === "pan" && this.panPixels(dx, dy)));
      }));
    const end = (e) => {
      (pointers.delete(e.pointerId),
        (this.pointerCount = pointers.size),
        pointers.size < 2 &&
          mode === "pinch" &&
          ((mode = null), (pinch = null)),
        pointers.size ||
          ((mode = null),
          (last = null),
          setTimeout(() => {
            this.dragging = !1;
          }, 0)));
    };
    ((this.cancelGesture = (pointerId) => {
      ((mode = null),
        (last = null),
        (pinch = null),
        pointerId !== void 0 && (this.claimedPointer = pointerId));
    }),
      el.addEventListener("pointerup", end),
      el.addEventListener("pointercancel", end),
      el.addEventListener(
        "wheel",
        (e) => {
          if (!this.enabled) return;
          e.preventDefault();
          const dy =
            e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
          this.#zoomAt(e.clientX, e.clientY, Math.exp(dy * 0.0012));
        },
        { passive: !1 },
      ));
  }
  #pinchState(pointers) {
    const [a, b] = [...pointers.values()];
    return {
      d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
    };
  }
  orbitPixels(dx, dy) {
    const speed = (Math.PI * 1.4) / Math.max(this.height || 600, 300),
      pivot = this.pivot ?? this.target,
      cam = this.target.clone().addScaledVector(this.dir, this.distance),
      right = new THREE.Vector3().crossVectors(this.up, this.dir).normalize(),
      free = this.orbitMode !== "turntable";
    let q;
    if (free) {
      // Trackball: sideways drag turns about the screen's vertical axis, vertical drag about the screen's
      // horizontal axis. Nothing is clamped, so the model can be turned endlessly in every direction.
      const qy = new THREE.Quaternion().setFromAxisAngle(this.up, -dx * speed),
        qx = new THREE.Quaternion().setFromAxisAngle(right, -dy * speed);
      q = qy.multiply(qx);
    } else {
      const qz = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        -dx * speed,
      );
      let qx = new THREE.Quaternion().setFromAxisAngle(right, -dy * speed);
      const testDir = this.dir.clone().applyQuaternion(qx);
      Math.abs(testDir.z) > 0.995 &&
        Math.abs(testDir.z) > Math.abs(this.dir.z) &&
        (qx = new THREE.Quaternion());
      q = qz.multiply(qx);
    }
    const rot = (v, around) =>
        v.clone().sub(around).applyQuaternion(q).add(around),
      newCam = rot(cam, pivot),
      newTarget = rot(this.target, pivot);
    this.dir.applyQuaternion(q).normalize();
    this.up.applyQuaternion(q).normalize();
    // keep (dir, up) orthonormal; many small free turns would otherwise drift
    this.up.addScaledVector(this.dir, -this.up.dot(this.dir)).normalize();
    this.target.copy(newTarget);
    this.distance = newCam.distanceTo(newTarget);
    this.update();
  }
  panPixels(dx, dy) {
    const h = Math.max(this.height || 600, 1),
      worldPerPx =
        (2 *
          this.distance *
          Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2))) /
        h,
      right = new THREE.Vector3().crossVectors(this.up, this.dir).normalize();
    (this.target
      .addScaledVector(right, -dx * worldPerPx)
      .addScaledVector(this.up, dy * worldPerPx),
      this.update());
  }
  #zoomAt(clientX, clientY, factor) {
    const rect = this.dom.getBoundingClientRect(),
      ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      ),
      before = this.#worldAtNdc(ndc);
    ((this.distance = THREE.MathUtils.clamp(this.distance * factor, 1e-4, 1e7)),
      this.update());
    const after = this.#worldAtNdc(ndc);
    (this.target.add(before.sub(after)), this.update());
  }
  #worldAtNdc(ndc) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      this.dir,
      this.target,
    );
    return (
      ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? this.target.clone()
    );
  }
  worldPerPixel(point) {
    const h = Math.max(this.height || 600, 1);
    return this.isOrtho
      ? (this.ortho.top - this.ortho.bottom) / h
      : (2 *
          this.persp.position.distanceTo(point) *
          Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2))) /
          h;
  }
}
function basis(dir, up) {
  const z = dir.clone().normalize(),
    x = new THREE.Vector3().crossVectors(up, z).normalize(),
    y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, z),
  );
}
export { Navigation, VIEWS };
