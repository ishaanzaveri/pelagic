import * as T from "three";
import { V, tau, damp, clamp, type Vec } from "./math";
import { material } from "./ocean";
const { sin, cos } = Math;
const suit = material(0x152432, 0.46),
  rubber = material(0x0a111b),
  panel = material(0x283c4b),
  trim = material(0x67e4d9),
  steel = material(0x859199, 0.28),
  glass = material(0x124051, 0.09);
function attach(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  mat: T.Material,
  x = 0,
  y = 0,
  z = 0
) {
  const m = new T.Mesh(geometry, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
// Smooth elliptical cross sections along the swimmer's longitudinal axis.
type Section = [number, number, number, number?];
function loft(
  parent: T.Object3D,
  mat: T.Material,
  sections: Section[],
  x = 0,
  y = 0,
  z = 0
) {
  const path = new T.CatmullRomCurve3(
    sections.map(([z, w, h]) => new V(w, h, z))
  );
  const axis = new T.CatmullRomCurve3(
    sections.map(([z, , , offset]) => new V(0, offset ?? 0, z))
  );
  const pos: number[] = [],
    idx: number[] = [],
    n = 32,
    steps = sections.length * 4;
  for (let i = 0; i <= steps; i++) {
    const a = path.getPoint(i / steps),
      mid = axis.getPoint(i / steps);
    for (let j = 0; j < n; j++) {
      const t = (j * tau) / n,
        k = i * n + j,
        l = i * n + ((j + 1) % n);
      pos.push(a.x * cos(t), mid.y + a.y * sin(t), a.z);
      if (i < steps) idx.push(k, l, k + n, l, l + n, k + n);
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return attach(parent, g, mat, x, y, z);
}
function pipe(o: T.Object3D, m: T.Material, r: number, ...pts: number[][]) {
  return attach(
    o,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(pts.map((p) => new V(...p))),
      24,
      r,
      8
    ),
    m
  );
}
function joint(o: T.Object3D, x: number, y: number, z: number) {
  const g = new T.Group();
  o.add(g);
  g.position.set(x, y, z);
  return g;
}
function limb(root: T.Group, s: number) {
  const hip = joint(root, s * 0.089, 0, 0);
  loft(hip, suit, [
    [-0.075, 0.016, 0.025],
    [-0.014, 0.088, 0.105],
    [0.075, 0.092, 0.099],
    [0.19, 0.084, 0.083],
    [0.34, 0.065, 0.068],
    [0.42, 0.057, 0.062],
    [0.475, 0.008, 0.013],
  ]);
  pipe(
    hip,
    panel,
    0.005,
    [0.088 * s, 0.013, 0.04],
    [0.077 * s, 0.02, 0.21],
    [0.056 * s, 0.014, 0.39]
  );
  const shin = joint(hip, 0, 0, 0.416);
  loft(shin, suit, [
    [-0.052, 0.013, 0.027],
    [0, 0.056, 0.062],
    [0.066, 0.058, 0.064, 0.007],
    [0.15, 0.064, 0.072, 0.013],
    [0.24, 0.052, 0.055, 0.014],
    [0.355, 0.034, 0.039],
    [0.43, 0.035, 0.035],
    [0.46, 0.015, 0.012],
  ]);
  const foot = joint(shin, 0, 0, 0.39);
  loft(foot, rubber, [
    [-0.044, 0.016, 0.015],
    [0.018, 0.045, 0.055],
    [0.135, 0.056, 0.04, -0.022],
    [0.239, 0.06, 0.024, -0.04],
    [0.265, 0.024, 0.009, -0.04],
  ]);
  const blade = new T.PlaneGeometry(1, 1, 12, 32).rotateX(-Math.PI / 2);
  const colors: number[] = [];
  const attr = blade.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    const u = attr.getX(i) * 2,
      v = attr.getZ(i) + 0.5;
    attr.setXYZ(
      i,
      u * (0.053 + 0.048 * Math.min(v * 3, 1)),
      0,
      v * 0.768 + 0.145 + 0.046 * u * u * v ** 6
    );
    const col = new T.Color(
      Math.abs(u) > 0.96 ? 0x50cfc7 : v > 0.89 && v < 0.94 ? 0x457077 : 0x102432
    );
    colors.push(col.r, col.g, col.b);
  }
  blade.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const carbon = material(0xffffff, 0.31);
  carbon.vertexColors = true;
  carbon.side = T.DoubleSide;
  const fin = attach(foot, blade, carbon);
  const shoulder = joint(root, s * 0.193, -0.01, -0.475);
  loft(shoulder, suit, [
    [-0.07, 0.01, 0.01],
    [-0.022, 0.062, 0.07],
    [0.046, 0.066, 0.071],
    [0.155, 0.057, 0.06],
    [0.26, 0.045, 0.046],
    [0.304, 0.026, 0.029],
    [0.32, 0.002, 0.002],
  ]);
  loft(shoulder, trim, [
    [0.094, 0.063, 0.067],
    [0.103, 0.062, 0.066],
  ]);
  const elbow = joint(shoulder, 0, 0, 0.277);
  loft(elbow, panel, [
    [-0.041, 0.018, 0.02],
    [0, 0.046, 0.047],
    [0.083, 0.046, 0.048],
    [0.216, 0.03, 0.029],
    [0.265, 0.026, 0.023],
  ]);
  if (s < 0) {
    loft(elbow, rubber, [
      [0.186, 0.034, 0.036],
      [0.231, 0.032, 0.034],
    ]);
    attach(
      elbow,
      new T.CylinderGeometry(0.027, 0.027, 0.016, 32),
      steel,
      0,
      0.034,
      0.207
    );
    attach(
      elbow,
      new T.CylinderGeometry(0.022, 0.022, 0.017, 32),
      glass,
      0,
      0.036,
      0.207
    );
  }
  loft(elbow, rubber, [
    [0.24, 0.025, 0.022],
    [0.306, 0.043, 0.02],
    [0.341, 0.036, 0.014],
    [0.352, 0.008, 0.009],
  ]);
  for (let i = 0; i < 4; i++)
    pipe(
      elbow,
      rubber,
      0.009,
      [(i - 1.5) * 0.018, 0, 0.32],
      [(i - 1.5) * 0.019, -0.006, 0.365],
      [(i - 1.5) * 0.02, -0.024, 0.412 - 0.01 * Math.abs(i - 1)]
    );
  pipe(
    elbow,
    rubber,
    0.013,
    [-s * 0.02, 0, 0.29],
    [-s * 0.05, -0.016, 0.32],
    [-s * 0.058, -0.026, 0.351]
  );
  const update = (
    phase: number,
    power: number,
    time: number,
    aboard: boolean,
    scuba: boolean
  ) => {
    fin.scale.set(scuba ? 1.15 : 1, 1, scuba ? 0.72 : 1);
    fin.visible = !aboard;
    if (aboard) {
      hip.rotation.set(0.05, s * 0.08, 0);
      shin.rotation.x = -0.09;
      foot.rotation.x = 1.28;
      shoulder.rotation.set(0.09 + 0.03 * sin(time), s * 0.1, 0);
      elbow.rotation.set(0.2, -s * 0.07, 0);
      return;
    }
    const k = s * sin(phase);
    hip.rotation.x = 0.355 * k * power + 0.055 * sin(time * 1.7 + s);
    hip.rotation.y = s * (0.055 + 0.052 * (1 - power));
    shin.rotation.x = -(
      0.11 +
      0.31 * power * (1 + s * sin(phase - 0.95)) * 0.5
    );
    foot.rotation.x = 0.22 + 0.23 * s * sin(phase - 1.38) * power;
    for (let i = 0; i < attr.count; i++) {
      const d = attr.getZ(i) - 0.145;
      attr.setY(
        i,
        -0.044 +
          d *
            d *
            (0.37 * s * sin(phase - 1.83 - d * 1.75) * power +
              0.05 * sin(time * 2 + s)) +
          0.38 * attr.getX(i) ** 2
      );
    }
    attr.needsUpdate = true;
    blade.computeVertexNormals();
  };
  const palm = joint(elbow, 0, 0, 0.32);
  const axis = new V(0, 0, 1);
  function arm(time: number, target: Vec | null, weight: number) {
    shoulder.rotation.set(
      0.19 + 0.13 * sin(time * 1.7 + s),
      s * (0.19 + 0.09 * cos(time)),
      0
    );
    elbow.rotation.set(0.21 + 0.12 * sin(time * 2), -s * 0.25, 0);
    if (!target || !weight) return;
    // Solve the two-link arm to the snout. The elbow bends out to the
    // diver's side instead of stretching either bone to meet the target.
    const line = target.clone().sub(shoulder.position);
    const upper = elbow.position.z,
      lower = palm.position.z;
    const d = clamp(line.length(), 0.15, upper + lower - 0.0001);
    line.normalize();
    const along = (upper * upper - lower * lower + d * d) / (2 * d);
    const bend = new V(s, 0.32, 0);
    bend.addScaledVector(line, -bend.dot(line)).normalize();
    const jointOffset = line
      .clone()
      .multiplyScalar(along)
      .addScaledVector(
        bend,
        Math.sqrt(Math.max(0, upper * upper - along * along))
      );
    const forearm = line.multiplyScalar(d).sub(jointOffset);
    const upperRotation = new T.Quaternion().setFromUnitVectors(
      axis,
      jointOffset.normalize()
    );
    const lowerRotation = new T.Quaternion().setFromUnitVectors(
      axis,
      forearm.normalize()
    );
    shoulder.quaternion.slerp(upperRotation, weight);
    elbow.quaternion.slerp(
      upperRotation.invert().multiply(lowerRotation),
      weight
    );
  }
  return { update, fin, arm, palm, side: s };
}
export type Reach = { point: Vec; side: number; yaw: number };
// The harness and cylinder share the torso frame. The regulator turns
// with the diver's head and the final hose section follows its socket.
function scubaKit(body: T.Group, head: T.Group) {
  const pack = joint(body, 0, 0, 0);
  const yellow = material(0xffbb22, 0.43),
    alloy = material(0xc9d8db, 0.31);
  const cylinder = joint(pack, 0, 0.257, 0);
  loft(cylinder, alloy, [
    [-0.554, 0.006, 0.006],
    [-0.544, 0.044, 0.044],
    [-0.521, 0.077, 0.077],
    [-0.485, 0.088, 0.088],
    [0.064, 0.088, 0.088],
    [0.087, 0.081, 0.081],
    [0.095, 0.001, 0.001],
  ]);
  for (const [z, w, m] of [
    [-0.495, 0.034, yellow],
    [-0.34, 0.05, rubber],
    [-0.095, 0.05, rubber],
    [0.034, 0.013, yellow],
    [0.063, 0.04, rubber],
  ] as const) {
    loft(cylinder, m, [
      [z, 0.091, 0.091],
      [z + w, 0.091, 0.091],
    ]);
  }
  loft(cylinder, rubber, [
    [0.074, 0.092, 0.092],
    [0.102, 0.092, 0.092],
    [0.103, 0.001, 0.001],
  ]);
  attach(
    cylinder,
    new T.CylinderGeometry(0.022, 0.022, 0.085, 16).rotateX(Math.PI / 2),
    steel,
    0,
    0,
    -0.563
  );
  attach(
    cylinder,
    new T.CylinderGeometry(0.026, 0.026, 0.123, 16).rotateZ(Math.PI / 2),
    steel,
    0,
    0,
    -0.592
  );
  attach(
    cylinder,
    new T.CylinderGeometry(0.032, 0.032, 0.04, 16).rotateZ(Math.PI / 2),
    rubber,
    -0.065,
    0,
    -0.592
  );
  for (const s of [-1, 1]) {
    loft(
      pack,
      rubber,
      [
        [-0.56, 0.02, 0.02],
        [-0.5, 0.064, 0.074],
        [-0.28, 0.087, 0.092],
        [-0.09, 0.085, 0.083],
        [-0.04, 0.02, 0.02],
      ],
      s * 0.108,
      0.105
    );
    pipe(
      pack,
      panel,
      0.034,
      [s * 0.09, 0.15, -0.39],
      [s * 0.138, 0.086, -0.537],
      [s * 0.145, -0.049, -0.553],
      [s * 0.12, -0.114, -0.373],
      [s * 0.129, -0.09, -0.18]
    );
    pipe(
      pack,
      trim,
      0.006,
      [s * 0.15, 0.162, -0.47],
      [s * 0.173, 0.166, -0.28],
      [s * 0.17, 0.153, -0.13]
    );
    attach(
      pack,
      new T.BoxGeometry(0.062, 0.039, 0.05),
      steel,
      s * 0.12,
      -0.136,
      -0.337
    );
  }
  pipe(
    pack,
    yellow,
    0.011,
    [-0.022, 0.25, -0.586],
    [-0.225, 0.19, -0.48],
    [-0.246, 0.124, -0.158],
    [-0.16, -0.085, -0.206]
  );
  attach(
    pack,
    new T.CylinderGeometry(0.04, 0.041, 0.034, 24),
    yellow,
    -0.16,
    -0.11,
    -0.206
  );
  const valve = joint(head, 0, -0.117, -0.125);
  attach(valve, new T.CylinderGeometry(0.051, 0.049, 0.075, 28), rubber);
  attach(valve, new T.CylinderGeometry(0.037, 0.037, 0.079, 28), steel);
  attach(valve, new T.CylinderGeometry(0.027, 0.027, 0.083, 28), panel);
  const hose = pipe(
    pack,
    rubber,
    0.013,
    [0.04, 0.25, -0.594],
    [0.24, 0.21, -0.573],
    [0.302, 0.046, -0.62],
    [0.176, -0.1, -0.77],
    [0, -0.11, -0.774]
  );
  const points = hose.geometry.attributes.position;
  const original = points.array.slice();
  const origin = new V(0, -0.11, -0.774);
  const tip = new V();
  return {
    pack,
    valve,
    fit() {
      head.updateMatrix();
      tip.copy(valve.position).applyMatrix4(head.matrix);
      tip.sub(origin);
      for (let i = 0; i < points.count; i++) {
        const t = Math.floor(i / 9) / 24;
        const weight = T.MathUtils.smoothstep(t, 0.48, 1);
        points.setXYZ(
          i,
          original[3 * i] + tip.x * weight,
          original[3 * i + 1] + tip.y * weight,
          original[3 * i + 2] + tip.z * weight
        );
      }
      points.needsUpdate = true;
    },
  };
}

export function diver(scene: T.Scene) {
  const body = new T.Group();
  scene.add(body);
  loft(body, suit, [
    [-0.622, 0.054, 0.06],
    [-0.555, 0.154, 0.083],
    [-0.497, 0.21, 0.104],
    [-0.422, 0.191, 0.126],
    [-0.335, 0.167, 0.115],
    [-0.203, 0.14, 0.096],
    [-0.107, 0.148, 0.099],
    [-0.023, 0.171, 0.119],
    [0.046, 0.156, 0.104],
    [0.096, 0.079, 0.052],
    [0.115, 0.01, 0.012],
  ]);
  loft(body, rubber, [
    [-0.17, 0.148, 0.104],
    [-0.12, 0.153, 0.107],
    [-0.106, 0.152, 0.107],
  ]);
  pipe(
    body,
    rubber,
    0.006,
    [0, 0.099, -0.54],
    [0, 0.127, -0.414],
    [0, 0.105, -0.25],
    [0, 0.1, -0.16]
  );
  for (const s of [-1, 1]) {
    pipe(
      body,
      panel,
      0.008,
      [s * 0.19, 0.052, -0.492],
      [s * 0.14, 0.083, -0.425],
      [s * 0.084, 0.079, -0.215],
      [s * 0.071, 0.085, -0.163]
    );
    pipe(
      body,
      trim,
      0.003,
      [s * 0.123, 0.093, -0.463],
      [s * 0.078, 0.115, -0.419],
      [s * 0.025, 0.126, -0.398]
    );
    attach(
      body,
      new T.BoxGeometry(0.072, 0.036, 0.064),
      steel,
      s * 0.082,
      0.087,
      -0.136
    ).rotation.z = -s * 0.39;
  }
  loft(body, suit, [
    [-0.69, 0.063, 0.069, 0.04],
    [-0.606, 0.073, 0.073, 0.022],
    [-0.504, 0.09, 0.081],
  ]);
  const head = joint(body, 0, 0.035, -0.635);
  loft(head, rubber, [
    [-0.186, 0.013, 0.02],
    [-0.161, 0.073, 0.081],
    [-0.092, 0.098, 0.117],
    [0.005, 0.089, 0.105],
    [0.055, 0.054, 0.055],
    [0.07, 0.01, 0.01],
  ]);
  for (const s of [-1, 1]) {
    const rim = attach(
      head,
      new T.TorusGeometry(0.045, 0.008, 12, 32),
      rubber,
      0.045 * s,
      -0.054,
      -0.157
    );
    rim.scale.y = 0.77;
    rim.rotation.y = -s * 0.21;
    const lens = attach(
      head,
      new T.SphereGeometry(0.043, 28, 16),
      glass,
      0.045 * s,
      -0.054,
      -0.158
    );
    lens.scale.set(1, 0.77, 0.31);
    lens.rotation.y = -s * 0.21;
    pipe(
      head,
      panel,
      0.012,
      [s * 0.077, -0.052, -0.16],
      [s * 0.1, -0.021, -0.084],
      [s * 0.083, 0.032, 0.008]
    );
  }
  const snorkel = joint(head, 0, 0, 0);
  pipe(
    snorkel,
    rubber,
    0.014,
    [-0.018, -0.083, -0.127],
    [-0.119, -0.098, -0.094],
    [-0.12, 0.016, -0.044],
    [-0.116, 0.185, 0.067],
    [-0.107, 0.248, 0.136]
  );
  pipe(snorkel, trim, 0.015, [-0.11, 0.219, 0.108], [-0.107, 0.248, 0.136]);
  const legs = [limb(body, -1), limb(body, 1)];
  const kit = scubaKit(body, head);
  let phase = 0,
    power = 0.18,
    reach = 0,
    target: Vec | null = null,
    hand = 0;
  return {
    body,
    regulator: kit.valve,
    palm: () => legs[hand > 0 ? 1 : 0].palm.getWorldPosition(new V()),
    poseArms(dt: number, time: number, aim: Reach | null) {
      if (aim) {
        hand = aim.side;
        target = body.worldToLocal(aim.point.clone());
      }
      reach = damp(reach, aim ? 1 : 0, aim ? 16 : 6, dt);
      if (reach < 0.01) target = null;
      for (const leg of legs)
        leg.arm(time, target, leg.side === hand ? reach : 0);
    },
    // Sweep the actual deformed blades, including the different scuba scale.
    finSamples() {
      const offsets: Vec[] = [];
      for (const { fin } of legs) {
        fin.updateWorldMatrix(true, false);
        const attr = fin.geometry.attributes.position;
        for (let row = 0; row <= 32; row += 8) {
          offsets.push(
            new V()
              .fromBufferAttribute(attr, row * 13 + 6)
              .applyMatrix4(fin.matrixWorld)
              .sub(body.position)
          );
        }
      }
      return offsets;
    },
    equip(scuba: boolean) {
      kit.pack.visible = kit.valve.visible = scuba;
      snorkel.visible = !scuba;
      if (scuba) kit.fit();
    },
    animate(
      dt: number,
      time: number,
      kick: number,
      look: number,

      hurt: number,
      aboard = false
    ) {
      power = damp(power, kick, 4, dt);
      phase += dt * (2 + power * 4.1);
      if (aboard) {
        reach = 0;
        target = null;
      }
      head.rotation.set(
        aboard ? -1.26 + 0.04 * sin(time) : 0.29 + 0.08 * sin(time * 2),
        clamp(
          target ? -Math.atan2(target.x, -target.z) * reach : -look,
          -0.82,
          0.82
        ),
        hurt * 0.28
      );
      for (const { update } of legs)
        update(phase, power, time, aboard, kit.pack.visible);
      return sin(phase * 2) * power;
    },
  };
}
