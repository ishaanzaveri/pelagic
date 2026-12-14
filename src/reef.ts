import { mooringPoint } from "./dive";
import { branches } from "./branches";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as T from "three";
import { MeshoptSimplifier as simplify } from "meshoptimizer";
import { model } from "./models";
import { immerse, material } from "./ocean";
import { arches, floor, obstacle, shelf, texture } from "./terrain";
import { random, tau, V, type Vec } from "./math";
import { prefs } from "./swim";
const rand = random(324),
  { sin, cos } = Math;

function limestone() {
  const g = new T.IcosahedronGeometry(1, 10),
    { position: p, uv } = g.attributes;
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const w =
      sin(x * 7 + z * 5) * cos(y * 8) +
      0.42 * cos(z * 21 + x * 11) * sin(y * 14);
    const d = 1 + 0.144 * w;
    p.setXYZ(i, x * d, y * (1 + 0.079 * w), z * d);
    const c = 0.74 + 0.32 * y + 0.14 * w;
    colors.push(c, c * 0.93, c * 0.72);
    uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.5);
  }
  g.deleteAttribute("normal");
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const smooth = mergeVertices(g);
  smooth.computeVertexNormals();
  return new T.Mesh(
    smooth,
    immerse(
      new T.MeshStandardMaterial({
        map: texture("rock_surface"),
        normalMap: texture("rock_surface", true),
        vertexColors: true,
      })
    )
  );
}
function grass() {
  const pts: number[] = [],
    faces: number[] = [];
  for (let i = 0; i < 46; i++) {
    const x = rand() * 2 - 1,
      z = rand() * 2 - 1,
      h = 0.21 + rand() * 0.54,
      s = rand() * 0.42;
    for (let j = 0; j <= 4; j++) {
      const t = j / 4,
        w = (1 - t * 0.88) * 0.032,
        k = pts.length / 3;
      for (const side of [-1, 1])
        pts.push(
          x + side * w + s * t * t,
          h * t,
          z + side * w * cos(i) + 0.094 * t
        );
      if (j < 4) faces.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  const mat = immerse(
    new T.MeshStandardMaterial({ color: 0x829043, side: T.DoubleSide }),
    "grass",
    (s) => {
      s.vertexShader =
        "uniform float clockTime;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
   #include <begin_vertex>
   transformed.x+=position.y*position.y*.49*sin(clockTime*1.6+position.z+instanceMatrix[3].x);`
        );
    }
  );
  return new T.Mesh(g, mat);
}
function batch(
  scene: T.Scene,
  source: ReturnType<typeof grass> | Awaited<ReturnType<typeof model>>,
  lod: boolean
) {
  const g = source.geometry;
  const far = g.clone();
  if (g.index && g.attributes.position.count > 1000) {
    const [index] = simplify.simplify(
      g.index!.array as Uint32Array,
      g.attributes.position.array as Float32Array,
      3,
      lod ? 2400 : 900,
      0.28
    );
    far.setIndex(new T.BufferAttribute(index, 1));
  }
  const make = (geom: T.BufferGeometry, size: number) => {
    const m = new T.InstancedMesh(geom, source.material, size);
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.castShadow = geom === g;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(m);
    return m;
  };
  const high = make(g, lod ? 75 : 1000),
    low = make(far, 600);
  type Item = { p: Vec; m: T.Matrix4; c: T.Color; r: number };
  const cells = new Map<number, Item[]>();
  const cell = (x: number, z: number) =>
    Math.floor(x / 24) * 1024 + Math.floor(z / 24);
  function place(p: Vec, r: Vec, yaw = 0, c = new T.Color(1, 1, 1), tilt = 0) {
    const m = new T.Matrix4().compose(
      p,
      new T.Quaternion().setFromEuler(new T.Euler(tilt, yaw, 0, "YXZ")),
      r
    );
    const key = cell(p.x, p.z);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push({ p, m, c, r: r.length() });
  }
  function update(p: Vec, frustum: T.Frustum) {
    high.count = low.count = 0;
    const sphere = new T.Sphere();
    const range = lod ? 25 + prefs.quality * 6 : 48 + prefs.quality * 6;
    for (let x = p.x - range; x < p.x + range + 24; x += 24)
      for (let z = p.z - range; z < p.z + range + 24; z += 24)
        for (const b of cells.get(cell(x, z)) ?? []) {
          const d = p.distanceToSquared(b.p);
          if (d > range * range) continue;
          if (
            d > (lod ? 12 : 75) &&
            !frustum.intersectsSphere(sphere.set(b.p, b.r))
          )
            continue;
          const cutoff = lod
            ? (2.6 + prefs.quality * 1.24) * Math.min(1.5, b.r)
            : 10 + 2 * prefs.quality;
          const m = d < cutoff ** 2 ? high : low;
          if (m.count >= m.instanceMatrix.count) continue;
          if (lod && m === low && d > 141 * b.r * b.r * (1 + prefs.quality))
            continue;
          m.setMatrixAt(m.count, b.m);
          m.setColorAt(m.count++, b.c);
        }
    for (const m of [high, low]) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  return { place, update };
}
export async function reef(scene: T.Scene) {
  const names = [
    "brain-coral",
    "elkhorn-coral",
    "sea-fan-coral",
    "staghorn-coral",
    "table-coral",
    "tube-sponge",
  ];
  const corals = await Promise.all(names.map(model));
  await simplify.ready;
  const stones = batch(scene, limestone(), false),
    blades = batch(scene, grass(), false);
  const thickets = batch(scene, branches(), true);
  const batches = corals.map((mesh, i) => {
    const mat = mesh.material;
    if (i === 2) mat.color.setRGB(2.2, 0.61, 0.49);
    else mat.color.setRGB(1.58, 1.08, 0.91);
    mat.metalness = 0;
    mat.roughness = 0.82;
    immerse(mat, "coral" + i, (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <map_fragment>",
        `
      #include <map_fragment>
      diffuseColor.rgb*=vec3(1.2,1.,.94);
      diffuseColor.rgb+=vec3(.065,.014,.003)*texture2D(oceanMap,pelagicPos.xz*2.).a;`
      );
      if (i === 2) {
        s.vertexShader =
          "varying vec2 fan;\n" +
          s.vertexShader.replace(
            "#include <project_vertex>",
            "fan=position.xy;\n #include <project_vertex>"
          );
        s.fragmentShader =
          "varying vec2 fan;\n" +
          s.fragmentShader.replace(
            "#include <map_fragment>",
            `
         #include <map_fragment>
         vec2 q=fan+vec2(0.,.97);
         float veins=abs(sin(atan(q.x,q.y)*49.+texture2D(oceanMap,q*.25).a*5.));
         float lace=texture2D(oceanMap,q*1.8).r;
         if(q.y>.17 && veins>.36 && lace<.1)discard;
         diffuseColor.rgb=mix(vec3(.31,.058,.042),diffuseColor.rgb,veins)*(.62+lace*1.4);`
          );
      }
      if (i === 2 || i === 5)
        s.vertexShader =
          "uniform float clockTime;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            `
    #include <begin_vertex>
    transformed.z+=.065*pow(max(0.,position.y+.95),2.)*sin(clockTime*1.25+position.x+instanceMatrix[3].z);`
          );
    });
    return batch(scene, mesh, true);
  });
  function rock(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    b: number,
    n: number,
    arch = false
  ) {
    // Keep seeded outcrops and their colonies on the sides of the swim-through.
    // Move them before placement so visuals and collisions stay in sync.
    if (!arch && w > 0.4)
      for (const center of arches) {
        const offset = x - center.x;
        const margin = 1.35 + w * 1.4;
        if (Math.abs(z - center.z) > 3 + b || Math.abs(offset) >= margin)
          continue;
        const newX = center.x + (offset < 0 ? -margin : margin);
        y += floor(newX, z) - floor(x, z);
        x = newX;
      }
    const p = new V(x, y, z),
      r = new V(w, h, b);
    stones.place(
      p,
      r,
      0,
      new T.Color().setHSL(0.08 + rand() * 0.16, 0.22, 0.55 + rand() * 0.31)
    );
    if (w > 0.44) obstacle({ p, r });
    for (let i = 0; i < n; i++) {
      const type = Math.floor(rand() * 6),
        theta = (tau * i) / n + rand() * 0.48,
        dist = i === 0 ? 0.14 : 0.43 + rand() * 0.42;
      const radius = Math.min(1.12, (0.25 + rand() * 0.48) * Math.min(w, 1.58));
      const sy = radius * (0.76 + rand() * 0.59),
        base = y + h * Math.sqrt(1 - dist * dist);
      const y0 = base + sy * [0.18, 0.37, 0.78, 0.41, 0.24, 0.64][type] - 0.035;
      const pos = new V(
        x + cos(theta) * w * dist,
        y0,
        z + sin(theta) * b * dist
      );
      const color = new T.Color().setHSL(
        rand() < 0.65 ? rand() * 0.14 : 0.8 + rand() * 0.2,
        0.28 + rand() * 0.46,
        0.68 + rand() * 0.24
      );
      if ((i === 0 || i === 2) && w > 0.7) {
        const spread = radius * 0.9;
        thickets.place(
          new V(pos.x, base - 0.035, pos.z),
          new V(spread, sy, spread),
          theta,
          color
        );
        obstacle({
          p: new V(pos.x, base + 0.34 * sy, pos.z),
          r: new V(spread * 0.83, 0.57 * sy, spread * 0.83),
        });
        if (type === 2 || i === 2) continue;
      }
      batches[type].place(
        pos,
        new V(radius, sy, radius),
        rand() * tau,
        color,
        (rand() - 0.5) * 0.5
      );
      if (sy > 0.23)
        obstacle({
          p: pos,
          r: new V(radius * 0.94, sy * 0.91, radius * 0.94),
        });
    }
  }
  function patch(x: number, z: number, size: number, h: number) {
    const y = floor(x, z);
    rock(x, y - 0.13, z, size, h, size * 0.85, 6);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        d = (0.76 + rand() * 0.8) * size;
      const xx = x + cos(a) * d,
        zz = z + sin(a) * d,
        s = (0.18 + rand() * 0.44) * size;
      const ground = floor(xx, zz);
      rock(
        xx,
        ground - 0.09,
        zz,
        s,
        s * (0.47 + rand() * 0.6),
        s * 0.82,
        s > 0.41 ? 3 : 0
      );
      blades.place(
        new V(xx + s, ground - 0.12, zz),
        new V(0.57, 0.73, 0.57),
        a
      );
    }
  }
  // Frame a sandy channel from the mooring out to the wall.
  for (const [x, z, w, h] of [
    [-6, -5, 1.72, 1.23],
    [6, -10, 2, 1.8],
    [-5, -15, 2.5, 2.1],
    [-5.8, -24.5, 2.23, 2.68],
    [5.8, -24, 2.2, 3.62],
    [-8, -33, 3.6, 4],
    [4, -37, 2.45, 3],
    [6, -47, 3, 3.8],
    [-5, -54, 3.5, 4],
  ])
    patch(x, z, w, h);
  for (let i = 0; i < 1700; i++) {
    const x = rand() * 496 - 248,
      z = rand() * 304 - 80,
      s = shelf(x, z);
    if ((Math.abs(x) < 10 && z < 5) || s > 60 || (s < 10 && rand() < 0.83))
      continue;
    const w = s < 10 ? 0.34 + rand() * 0.84 : 1.1 + rand() * 2.5;
    patch(x, z, w, w * (0.46 + rand() * 0.83));
  }
  for (let i = 0; i < 2500; i++) {
    const x = rand() * 490 - 245,
      z = rand() * 119 - 73;
    const s = shelf(x, z);
    if (s > 59 && s < 71) {
      const r = 1 + rand() * 3;
      rock(x, floor(x, z), z, r, r * 1.6, r * 1.38, s < 62 ? 3 : 0);
    } else if (s < 57) {
      const r = 0.08 + rand() * 0.24;
      rock(x, floor(x, z), z, r, r * 0.66, r, 0);
    }
  }
  for (const { x, y, z } of arches) {
    for (const sign of [-1, 1])
      rock(x + sign * 2.8, y - 1, z, 1.56, 5.5, 2.25, 4, true);
    rock(x, y + 3.95, z, 3.4, 0.88, 1.63, 8, true);
  }
  const frustum = new T.Frustum();
  return (camera: T.Camera) => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse
      )
    );
    for (const b of [stones, blades, thickets, ...batches])
      b.update(camera.position, frustum);
  };
}

export function mooring(scene: T.Scene) {
  const boat = new T.Group();
  scene.add(boat);
  const white = material(0xe5e4da),
    black = material(0x102432),
    metal = material(0x899fa6);
  boat.position.copy(mooringPoint);
  const shape = new T.Shape();
  shape.moveTo(-1.28, 3.1);
  shape.lineTo(-1.32, -0.7);
  shape.quadraticCurveTo(-1.18, -3.1, 0, -4);
  shape.quadraticCurveTo(1.18, -3.1, 1.32, -0.7);
  shape.lineTo(1.28, 3.1);
  shape.closePath();
  function part(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number
  ) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    boat.add(o);
    return o;
  }
  for (const [y, m] of [
    [-0.47, black],
    [0.04, white],
  ] as const)
    part(
      new T.ExtrudeGeometry(shape, {
        depth: 0.42,
        bevelThickness: 0.09,
        bevelSize: 0.08,
        bevelSegments: 5,
      }).rotateX(-Math.PI / 2),
      m,
      0,
      y,
      0
    );

  const teal = material(0x14506c, 0.3);
  const pane = material(0x336278, 0.16);
  part(new RoundedBoxGeometry(1.24, 0.97, 0.74, 4, 0.08), white, 0, 0.97, 0);
  part(
    new RoundedBoxGeometry(1.2, 0.64, 0.17, 4, 0.048),
    pane,
    0,
    1.67,
    0.23
  ).rotation.x = -0.19;
  part(
    new RoundedBoxGeometry(1.39, 0.35, 0.58, 4, 0.12),
    white,
    0,
    0.97,
    -1.01
  );
  part(new RoundedBoxGeometry(1.39, 0.47, 0.19, 4, 0.07), teal, 0, 1.24, -1.26);
  part(
    new T.TorusGeometry(0.18, 0.022, 8, 32),
    black,
    0.29,
    1.31,
    -0.47
  ).rotation.x = 0.4;
  part(
    new T.CylinderGeometry(0.016, 0.026, 1.57),
    white,
    -0.64,
    3.17,
    0.12
  ).rotation.x = -0.13;
  part(new T.CylinderGeometry(0.23, 0.23, 0.19, 30), white, 0, 2.54, 0.78);
  for (const h of [0.19, 0.49]) {
    const trim = new T.ExtrudeGeometry(shape, {
      depth: 0.038,
      bevelThickness: 0.012,
      bevelSize: 0.098,
      bevelSegments: 3,
    }).rotateX(-Math.PI / 2);
    part(trim, h > 0.2 ? black : teal, 0, h, 0);
  }

  for (const s of [-1, 1]) {
    for (const z of [-0.85, 1.1])
      part(
        new T.CylinderGeometry(0.032, 0.032, 1.91),
        metal,
        s * 0.83,
        1.46,
        z
      );

    const pts = [
      new V(s * 1.29, 0.51, -1.9),
      new V(s * 1.25, 0.9, -1.81),
      new V(s * 1.23, 0.91, 0.93),
      new V(s * 0.92, 0.97, 2.61),
      new V(0, 1.02, 3.94),
    ];
    part(
      new T.TubeGeometry(new T.CatmullRomCurve3(pts), 36, 0.024, 8),
      metal,
      0,
      0,
      0
    );
    for (const z of [-0.1, 1.24])
      part(new T.CylinderGeometry(0.02, 0.02, 0.46), metal, 1.22 * s, 0.72, z);
    part(
      new RoundedBoxGeometry(0.61, 0.95, 0.73, 5, 0.18),
      black,
      s * 0.56,
      0.41,
      -3.39
    ).rotation.x = -0.16;
    part(
      new RoundedBoxGeometry(0.62, 0.074, 0.74, 4, 0.034),
      teal,
      s * 0.56,
      0.52,
      -3.41
    );
    part(
      new T.CylinderGeometry(0.091, 0.086, 0.45, 16).rotateX(Math.PI * 0.5),
      metal,
      s * 0.56,
      -0.77,
      -3.46
    );
    for (let k = 0; k < 3; k++) {
      const a = (tau * k) / 3;
      const prop = part(
        new T.SphereGeometry(0.14, 12, 9),
        metal,
        s * 0.56 + 0.123 * sin(a),
        -0.77 + 0.123 * cos(a),
        -3.69
      );
      prop.scale.set(0.39, 1, 0.22);
      prop.rotation.z = -a;
    }
    part(new T.BoxGeometry(0.19, 0.83, 0.24), black, s * 0.56, -0.55, -3.38);
  }
  part(new RoundedBoxGeometry(2.08, 0.12, 2.62, 4, 0.056), white, 0, 2.43, 0.2);
  const anchor = new V(-6, floor(-6, 11), 11);
  const line = new T.Mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        anchor,
        new V(-5.36, -2.45, 9.78),
        new V(-5.7, 0.56, 7.8),
      ]),
      32,
      0.026,
      9
    ),
    material(0xe4c994)
  );
  scene.add(line);
  const block = new T.Mesh(new T.BoxGeometry(0.61, 0.28, 0.46), metal);
  block.position.copy(anchor);
  scene.add(block);
  obstacle({ p: mooringPoint, r: new V(1.48, 0.73, 3.93) });
  return (t: number) => {
    boat.position.y = 0.068 * sin(t * 1.26);
    boat.rotation.z = 0.043 * sin(t * 0.88);
  };
}
