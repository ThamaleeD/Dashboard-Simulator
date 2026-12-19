"use client";
// The live model: attacks fly in from the left, pass through the trees, and end up caught (blue) or past the guard (orange).
// The trees are a drawing; the share of dots that gets caught is the model's real test result.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { useEffect, useRef } from "react";

export type Shape = "row" | "pack" | "wild";
const DOTS = 700, TREES = 16, SAMPLES = 72, LOOP = 15;
const CAUGHT = new THREE.Vector3(7.4, 1.75, 0), MISSED = new THREE.Vector3(7.4, -1.75, 0);
const BLUE = new THREE.Color("#3987e5"), ORANGE = new THREE.Color("#ff6a1a"), WHITE = new THREE.Color("#cfd6ea");

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Where each tree stands: in a row (one after another), in a pack (voting together), or scattered. */
function spot(shape: Shape, k: number, r: () => number): [number, number, number, number] {
  if (shape === "row") return [-6.2 + k * 0.66, -2.3, Math.sin(k * 0.8) * 0.9, 0.8 + 0.012 * k];
  if (shape === "pack") return [-3.9 + (k % 4) * 1.75 + r() * 0.4, -2.5, -2.7 + (k >> 2) * 1.7 + r() * 0.4, 0.98];
  return [-5.6 + r() * 8.4, -2.4, -3 + r() * 5, 0.6 + r() * 0.65];
}

function treeLines(r: () => number) {
  const lines: number[] = [], tips: number[] = [];
  const grow = (p: THREE.Vector3, dir: THREE.Vector3, len: number, depth: number) => {
    const q = p.clone().addScaledVector(dir, len);
    lines.push(p.x, p.y, p.z, q.x, q.y, q.z);
    tips.push(q.x, q.y, q.z);
    if (!depth) return;
    const turn = r() * Math.PI;
    for (const side of [0, Math.PI]) {
      const out = new THREE.Vector3(Math.cos(turn + side), 0, Math.sin(turn + side));
      grow(q, dir.clone().multiplyScalar(0.78).addScaledVector(out, 0.55 + r() * 0.2).normalize(), len * (0.72 + r() * 0.1), depth - 1);
    }
  };
  grow(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 1.25, 6);
  return { lines, tips };
}

export default function Forest({ shape, missed, children }: { shape: Shape; missed: number; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const want = useRef({ shape, missed });
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    want.current = { shape, missed };
    redraw.current();
  }, [shape, missed]);

  useEffect(() => {
    const el = box.current!;
    let gl: THREE.WebGLRenderer;
    try {
      gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      return; // no WebGL: the numbers still show
    }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    gl.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    gl.setClearColor("#000000");
    el.prepend(gl.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const composer = new EffectComposer(gl);
    composer.addPass(new RenderPass(scene, cam));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.1, 0.22);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
    const trees = Array.from({ length: TREES }, (_, k) => {
      const { lines, tips } = treeLines(rng(k * 97 + 11));
      const g = new THREE.Group();
      const lg = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
      const pg = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(tips, 3));
      const lm = new THREE.LineBasicMaterial({ color: "#6f63e8", ...glow }), pm = new THREE.PointsMaterial({ color: "#b3a9ff", size: 0.045, ...glow });
      g.add(new THREE.LineSegments(lg, lm), new THREE.Points(pg, pm));
      scene.add(g);
      return { g, lg, pg, lm, pm, from: [0, -6, 0, 0.01], to: [0, -2.4, 0, 1] };
    });

    const r0 = rng(5);
    const dots = Array.from({ length: DOTS }, (_, i) => ({ u: (i + 0.5) / DOTS, phase: r0(), a: r0(), b: r0(), c: r0(), tree: Math.floor(r0() * TREES) }));
    const tables = [new Float32Array(DOTS * SAMPLES * 3), new Float32Array(DOTS * SAMPLES * 3)];
    const out = new Uint8Array(DOTS);
    let cur = { shape: "" as string, missed: -1 }, changed = -10;

    const build = (s: Shape, miss: number, time: number) => {
      const was = trees.map((t) => [t.g.position.x, t.g.position.y, t.g.position.z, t.g.scale.x]);
      const r = rng(31);
      trees.forEach((t, k) => {
        t.from = changed < 0 ? [0, -6, 0, 0.01] : was[k];
        t.to = spot(s, k, r);
      });
      tables[0].set(tables[1]);
      const v = new THREE.Vector3();
      dots.forEach((d, i) => {
        out[i] = d.u < miss ? 1 : 0;
        const j = (n: number) => (((d.a * 7.3 + d.b * 3.1 + n * 0.37) % 1) - 0.5);
        const pts = [new THREE.Vector3(-15, (d.a - 0.5) * 5, (d.b - 0.5) * 4), new THREE.Vector3(-9, (d.b - 0.5) * 3.2, (d.c - 0.5) * 3)];
        const through = s === "row" ? [0, 3, 6, 9, 12, 15] : [d.tree];
        for (const k of through) {
          const [x, y, z, size] = trees[k].to;
          pts.push(new THREE.Vector3(x + j(k) * 0.9, y + (2.4 + j(k + 2) * 2) * size, z + j(k + 5) * 1.2));
        }
        pts.push(new THREE.Vector3(4.7, j(9) * 0.5, j(4) * 0.5));
        // Spread evenly inside a ball whose volume follows the number of dots in it.
        const share = out[i] ? miss : 1 - miss, rad = 1.35 * Math.cbrt(share) * Math.cbrt(d.a), th = d.b * Math.PI * 2, cy = d.c * 2 - 1, sy = Math.sqrt(1 - cy * cy);
        pts.push((out[i] ? MISSED : CAUGHT).clone().add(new THREE.Vector3(rad * sy * Math.cos(th), rad * cy, rad * sy * Math.sin(th))));
        const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
        for (let q = 0; q < SAMPLES; q++) curve.getPoint(q / (SAMPLES - 1), v).toArray(tables[1], (i * SAMPLES + q) * 3);
      });
      if (changed < 0) tables[0].set(tables[1]);
      changed = time;
      cur = { shape: s, missed: miss };
    };

    const pos = new Float32Array(DOTS * 3), col = new Float32Array(DOTS * 3), tpos = new Float32Array(DOTS * 6), tcol = new Float32Array(DOTS * 6);
    const dg = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)).setAttribute("color", new THREE.BufferAttribute(col, 3));
    const tg = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(tpos, 3)).setAttribute("color", new THREE.BufferAttribute(tcol, 3));
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const cx = cv.getContext("2d")!, gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "#fff"); gr.addColorStop(0.35, "rgba(255,255,255,.8)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const dm = new THREE.PointsMaterial({ size: 0.24, map: tex, vertexColors: true, ...glow }), tm = new THREE.LineBasicMaterial({ vertexColors: true, ...glow });
    const pts = new THREE.Points(dg, dm), trails = new THREE.LineSegments(tg, tm);
    pts.frustumCulled = trails.frustumCulled = false;
    scene.add(pts, trails);

    const at = (i: number, p: number, mix: number, spin: number, o: Float32Array, n: number) => {
      const f = Math.min(SAMPLES - 1.001, Math.max(0, p) * (SAMPLES - 1)), q = Math.floor(f), k = f - q, b = (i * SAMPLES + q) * 3;
      for (let a = 0; a < 3; a++) {
        const v0 = tables[0][b + a] * (1 - k) + tables[0][b + a + 3] * k, v1 = tables[1][b + a] * (1 - k) + tables[1][b + a + 3] * k;
        o[n + a] = v0 + (v1 - v0) * mix;
      }
      if (p >= 1) {
        const x = o[n] - CAUGHT.x, z = o[n + 2], c = Math.cos(spin), s = Math.sin(spin);
        o[n] = CAUGHT.x + x * c - z * s;
        o[n + 2] = x * s + z * c;
      }
    };

    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      mouse.x = (e.clientX - b.left) / b.width - 0.5;
      mouse.y = (e.clientY - b.top) / b.height - 0.5;
    };
    el.addEventListener("pointermove", move);

    const c = new THREE.Color();
    const draw = (time: number) => {
      const w = want.current;
      if (w.shape !== cur.shape || w.missed !== cur.missed) build(w.shape, w.missed, time);
      const mix = still ? 1 : smooth(0, 1.6, time - changed);
      trees.forEach((t, k) => {
        const [x, y, z, s] = t.to.map((v, a) => t.from[a] + (v - t.from[a]) * mix);
        t.g.position.set(x, y, z);
        t.g.scale.setScalar(Math.max(0.01, s));
        t.g.rotation.y = time * 0.07 + k;
        // Row: light moves tree to tree. Pack: all light up together. Scattered: each on its own.
        const beat = cur.shape === "row" ? Math.exp(-((((time * 4) % (TREES + 5)) - k) ** 2) / 2.2) : cur.shape === "pack" ? Math.max(0, Math.sin(time * 1.6)) ** 6 : Math.max(0, Math.sin(time * (0.7 + (k % 5) * 0.19) + k * 2.4)) ** 10;
        t.lm.opacity = 0.2 + beat * 0.6;
        t.pm.opacity = 0.35 + beat * 0.65;
      });
      for (let i = 0; i < DOTS; i++) {
        const u = (time / LOOP + dots[i].phase) % 1;
        const p = u < 0.62 ? u / 0.62 : 1; // fly, then stay in the ball for the rest of the loop
        const spin = time * 0.25;
        at(i, p, mix, spin, pos, i * 3);
        tpos.set(pos.subarray(i * 3, i * 3 + 3), i * 6);
        if (p < 1) at(i, p - 0.022, mix, spin, tpos, i * 6 + 3);
        else tpos.set(pos.subarray(i * 3, i * 3 + 3), i * 6 + 3);
        const known = smooth(4.2, 5.2, pos[i * 3]), fade = smooth(0, 0.08, u) * (1 - smooth(0.95, 1, u));
        c.copy(WHITE).lerp(out[i] ? ORANGE : BLUE, known).multiplyScalar(fade * (known > 0.5 ? 1.5 : 0.75));
        c.toArray(col, i * 3);
        c.multiplyScalar(0.55).toArray(tcol, i * 6);
      }
      for (const g of [dg, tg]) g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
      mouse.sx += (mouse.x - mouse.sx) * 0.05;
      mouse.sy += (mouse.y - mouse.sy) * 0.05;
      const dist = Math.max(14.5, 21 / (2 * Math.tan(Math.PI / 12) * cam.aspect));
      cam.position.set(mouse.sx * 2.4 + Math.sin(time * 0.15) * 0.4, 1.2 - mouse.sy * 1.6, dist);
      cam.lookAt(0, 0, 0);
      composer.render();
      const v = new THREE.Vector3();
      for (const [name, ball] of [["caught", CAUGHT], ["missed", MISSED]] as const) {
        const tag = el.querySelector<HTMLElement>(`[data-ball=${name}]`);
        if (!tag) continue;
        v.copy(ball).setX(ball.x + 1.75).project(cam);
        tag.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
        tag.style.top = `${(0.5 - v.y * 0.5) * 100}%`;
      }
    };
    let raf = 0;
    const t0 = performance.now(), now = () => (performance.now() - t0) / 1000 + 20;
    const loop = () => {
      draw(now());
      raf = requestAnimationFrame(loop);
    };
    const size = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      gl.setSize(w, h, false);
      composer.setPixelRatio(gl.getPixelRatio());
      composer.setSize(w, h);
      if (still) draw(20);
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    size();
    if (still) redraw.current = () => draw(20);
    else loop();
    return () => {
      cancelAnimationFrame(raf);
      redraw.current = () => {};
      ro.disconnect();
      el.removeEventListener("pointermove", move);
      trees.forEach((t) => [t.lg, t.pg, t.lm, t.pm].forEach((x) => x.dispose()));
      [dg, tg, dm, tm, tex, bloom, composer, gl].forEach((x) => x.dispose());
      gl.domElement.remove();
    };
  }, []);

  return <div className="forest" ref={box}>{children}</div>;
}
