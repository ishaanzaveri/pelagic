import * as T from "three";
import { V, type Vec, random, tau } from "./math";
import { immerse } from "./ocean";

// Generate connected colonies with progressively finer, paler branches.
export function branches() {
  const rng = random(947),
    p: number[] = [],
    c: number[] = [],
    indices: number[] = [];
  function grow(start: Vec, axis: Vec, level: number) {
    const up = new V(0, 1, 0);
    const end = start
      .clone()
      .addScaledVector(axis, (0.16 + 0.041 * level) * (0.8 + 0.52 * rng()));
    const u = axis.clone().cross(up).normalize(),
      v = axis.clone().cross(u);
    const begin = p.length / 3;
    for (let j = 0; j < 3; j++) {
      const radius =
        (0.019 + 0.013 * level) * (1 - j * (level === 0 ? 0.48 : 0.17));
      for (let k = 0; k < 6; k++) {
        const a = (k * tau) / 6;
        const pos = start
          .clone()
          .lerp(end, j * 0.5)
          .addScaledVector(u, radius * Math.cos(a))
          .addScaledVector(v, radius * Math.sin(a));
        if (j === 1) pos.y -= 0.026;
        p.push(pos.x, pos.y, pos.z);
        const light = 0.55 + 0.29 * pos.y + 0.08 * rng(),
          tip = level === 0 ? j * j * 0.2 : 0;
        c.push(light * 1.5, light * 0.43 + tip, light * 0.14 + tip);
        const ix = begin + j * 6 + k,
          next = begin + j * 6 + ((k + 1) % 6);
        if (j < 2) indices.push(ix, next, ix + 6, next, next + 6, ix + 6);
      }
    }
    if (level > 0) {
      for (let k = 0; k < 3; k++) {
        const a = (tau * k) / 3 + rng() * 1.46;
        const child = axis
          .clone()
          .addScaledVector(u, 0.63 * Math.cos(a))
          .addScaledVector(v, 0.63 * Math.sin(a))
          .addScaledVector(up, 0.28)
          .normalize();
        grow(end.clone().lerp(start, rng() * 0.24), child, level - 1);
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    grow(
      new V(0, -0.28, 0),
      new V(Math.sin(a), 0.4 + rng(), Math.cos(a)).normalize(),
      3
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return new T.Mesh(
    g,
    immerse(new T.MeshStandardMaterial({ vertexColors: true }))
  );
}
