import * as T from "three";
import { immerse } from "./ocean";
import { collide, floor } from "./terrain";
import { V, random, tau, angle, damp, type Vec } from "./math";
import { prefs } from "./swim";
const rng = random(177),
  { sin, cos } = Math;
function fishShape() {
  const p: number[] = [],
    colors: number[] = [],
    idx: number[] = [];
  const rings = 18,
    n = 14;
  for (let i = 0; i <= rings; i++) {
    const u = i / rings,
      tail = u < 0.21;
    const r = tail
      ? 0.91 - 3.48 * u
      : Math.sin(Math.pow((u - 0.21) / 0.79, 0.83) * Math.PI) ** 0.69;
    for (let j = 0; j < n; j++) {
      const a = (j * tau) / n,
        k = i * n + j,
        l = i * n + ((j + 1) % n);
      const x = sin(a) * r * (tail ? 0.012 : 0.099),
        y = cos(a) * r * 0.24;
      p.push(x, y, u - 0.5 - (tail ? y * y * 1.57 : 0));
      const bar = u > 0.3 && u < 0.8 && sin(u * 32) > 0.53;
      const v = bar ? 0.36 : 1.1 - y;
      colors.push(v, v, v);
      if (i < rings) idx.push(k, k + n, l, l, k + n, l + n);
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
export function shoals(scene: T.Scene) {
  const mat = immerse(
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
    "school",
    (s) => {
      s.vertexShader =
        "uniform float clockTime;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
   #include <begin_vertex>
   transformed.x+=sin(clockTime*12.+instanceMatrix[3].x*4.+position.z*6.)*pow(.5-position.z,2.)*.17;`
        );
    }
  );
  const mesh = new T.InstancedMesh(fishShape(), mat, 1200);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  scene.add(mesh);
  const temp = new T.Object3D();
  const bands = Array.from({ length: 54 }, (_, i) => {
    const x = i < 8 ? [-4, 6, -7, 7, -3, 8, -9, 4][i] : rng() * 170 - 85;
    const z = i < 8 ? [-7, -14, -30, -29, -39, -51, -55, -64][i] : -rng() * 62;
    const center = new V(x, Math.min(-1.46, floor(x, z) + 2 + rng() * 2.5), z);
    const tint = new T.Color(
      [0xffc64c, 0x80ceff, 0xffe5a4, 0x92b5bf, 0xff9a32][i % 5]
    );
    const fish = Array.from({ length: 14 + Math.floor(rng() * 22) }, () => ({
      p: center
        .clone()
        .add(new V(rng() * 4 - 2, rng() * 2 - 1, rng() * 3 - 1.5)),
      v: new V(1, 0, 0),
      yaw: Math.PI / 2,
      pitch: 0,
      size: 0.115 + rng() * 0.187,
      c: tint.clone().multiplyScalar(0.51 + rng()),
    }));
    return { center, fish };
  });
  function draw(p: Vec, v: Vec, l: number, c: T.Color, slim = false) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    temp.position.copy(p);
    temp.scale.set(l, slim ? l * 0.29 : l, l);
    temp.lookAt(p.clone().add(v));
    temp.updateMatrix();
    mesh.setMatrixAt(mesh.count, temp.matrix);
    mesh.setColorAt(mesh.count++, c);
  }
  const silver = new T.Color(0x74848a);
  return (
    camera: Vec,
    diver: Vec,
    animals: { p: Vec; yaw: number; length: number }[],
    dt: number,
    t: number
  ) => {
    mesh.count = 0;
    for (const [i, { center, fish }] of bands.entries()) {
      if (camera.distanceToSquared(center) > (22 + prefs.quality * 9) ** 2)
        continue;
      const goal = center
        .clone()
        .add(
          new V(
            3.6 * sin(i + t * 0.38),
            0.56 * cos(i + t * 0.7),
            2.2 * cos(i + t * 0.38)
          )
        );
      const velocity = new V();
      for (const f of fish) velocity.add(f.v);
      velocity.divideScalar(fish.length);
      const threats = animals.filter(
        (a) => a.p.distanceToSquared(center) < 100
      );
      for (const f of fish) {
        const { p, v } = f;
        const a = goal
          .clone()
          .sub(p)
          .multiplyScalar(0.74)
          .addScaledVector(velocity, 0.39);
        for (const other of fish) {
          const d = other.p.distanceToSquared(p);
          if (other !== f && d < 0.51)
            a.addScaledVector(p.clone().sub(other.p), 0.38 / (d + 0.01));
        }
        const avoid = (target: Vec, r: number) => {
          const d = p.distanceTo(target);
          if (d < r)
            a.addScaledVector(p.clone().sub(target).normalize(), (r - d) * 4);
        };
        avoid(diver, 2.65);
        for (const animal of threats)
          avoid(animal.p, animal.length * 0.54 + 0.84);
        a.y += sin(t * 2.6 + p.x) * 0.23;
        // Limit angular speed even when the flock reverses or a fish stalls.
        const horizontal = Math.hypot(a.x, a.z);
        if (horizontal > 0.04) {
          const error = angle(Math.atan2(a.x, a.z) - f.yaw);
          f.yaw +=
            T.MathUtils.clamp(error, -0.72, 0.72) * (1 - Math.exp(-dt * 5));
        }
        f.pitch = damp(
          f.pitch,
          T.MathUtils.clamp(Math.atan2(a.y, horizontal), -0.85, 0.85),
          4,
          dt
        );
        const speed = damp(
          v.length(),
          T.MathUtils.clamp(a.length(), 0.18, 1.82),
          1.63,
          dt
        );
        v.set(
          sin(f.yaw) * cos(f.pitch),
          sin(f.pitch),
          cos(f.yaw) * cos(f.pitch)
        ).multiplyScalar(speed);
        p.addScaledVector(v, dt);
        collide(p, 0.17, true);
        p.y = Math.min(-0.28, p.y);
        draw(p, v, f.size, f.c);
      }
    }
    for (const a of animals.slice(0, 3)) {
      const v = new V(sin(a.yaw), 0, -cos(a.yaw));
      for (const sign of [-1, 1])
        draw(
          a.p
            .clone()
            .addScaledVector(v, -a.length * (0.19 + 0.064 * sign))
            .add(new V(v.z * sign * 0.29, -0.48, -v.x * sign * 0.29)),
          v,
          0.48,
          silver,
          true
        );
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
}
