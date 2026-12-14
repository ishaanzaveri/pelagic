import * as T from "three";
import { smoothstep, V, type Vec } from "./math";
import { immerse } from "./ocean";
const { sin, cos } = Math;
export function shelf(x: number, z: number) {
  return -z + 6 * sin(x * 0.11) + 3 * sin(0.29 * x) + 1.2 * cos(0.58 * x);
}
export function floor(x: number, z: number) {
  const s = shelf(x, z);
  const reef = smoothstep(s, 9, 43);
  const waves =
    0.26 * cos(0.51 * x + 0.18 * z) +
    0.36 * sin(0.31 * z + 0.18 * x) +
    0.24 * sin(0.8 * x) * cos(0.57 * z);
  return (
    -3.65 -
    4 * smoothstep(s, 1, 32) -
    6 * smoothstep(s, 25, 63) -
    76 * smoothstep(s, 57, 70) -
    40 * smoothstep(s, 66, 124) +
    waves * (0.55 + reef * 2.25) +
    reef * (1.45 * sin(x * 0.24) * cos(z * 0.3) + 0.18 * sin(2.1 * x + z))
  );
}
// The arch openings run parallel to Z. Share their locations with navigation.
export const arches = [
  [-11, -29],
  [13, -43],
  [-28, -51],
].map(([x, z]) => new V(x, floor(x, z), z));
const loader = new T.TextureLoader();
const maps = new Map<string, T.Texture>();
export async function loadTerrainMaps() {
  await Promise.all(
    ["sand_02", "rock_surface"].flatMap((name) =>
      [true, false].map(async (normal) => {
        const url =
          "./textures/" + name + (normal ? "_nor_gl" : "_diff") + "_1k.jpg";
        const t = await loader.loadAsync(url);
        if (!normal) t.colorSpace = T.SRGBColorSpace;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = 4;
        maps.set(name + normal, t);
      })
    )
  );
}
export function texture(name: string, normal = false) {
  return maps.get(name + normal)!;
}
export function terrain(scene: T.Scene) {
  const sand = texture("sand_02"),
    rock = texture("rock_surface");
  const mat = immerse(
    new T.MeshStandardMaterial({
      map: sand,
      normalMap: texture("sand_02", true),
      normalScale: new T.Vector2(0.52, 0.52),
    }),
    "floor",
    (s) => {
      s.uniforms.rockMap = { value: rock };
      s.fragmentShader =
        "uniform sampler2D rockMap;\n" +
        s.fragmentShader.replace(
          "#include <map_fragment>",
          `
   vec2 p=pelagicPos.xz;
   float noise=texture2D(oceanMap,p*.083).a;
   float r=p.y*24.+p.x*5.2+sin(p.x*2.6+p.y*1.75)+noise*4.;
   float ripple=(sin(r)+.48*cos(2.*r+.8))*(1.-smoothstep(.5,3.1,fwidth(r)));
   float rocky=smoothstep(.43,.86,noise*.57+smoothstep(6.,20.,-pelagicPos.y)*.51);
   vec3 beach=mix(texture2D(map,vMapUv).rgb,vec3(.92,.81,.63),.6)*(.86+ripple*.118+noise*.18);
   vec3 stone=texture2D(rockMap,vMapUv+pelagicPos.y*.17).rgb;
   diffuseColor.rgb=mix(beach,stone,rocky);`
        );
    }
  );
  const tiles: T.Mesh[] = [];
  for (let i = -10; i < 10; i++)
    for (let j = -10; j < 10; j++) {
      const x = i * 30 + 15,
        z = j * 30 + 15,
        res = z < -105 || z > 45 ? 12 : 60;
      const g = new T.PlaneGeometry(30, 30, res, res).rotateX(-Math.PI / 2);
      const { position: p, uv } = g.attributes;
      for (let k = 0; k < p.count; k++) {
        const xx = x + p.getX(k),
          zz = z + p.getZ(k);
        p.setY(k, floor(xx, zz));
        uv.setXY(k, xx * 0.32, zz * 0.32);
      }
      g.computeVertexNormals();
      const m = new T.Mesh(g, mat);
      m.position.set(x, 0, z);
      m.receiveShadow = true;
      scene.add(m);
      tiles.push(m);
    }
  return (p: Vec) => {
    for (const m of tiles)
      m.visible = Math.hypot(m.position.x - p.x, m.position.z - p.z) < 110;
  };
}

export type Boulder = { p: Vec; r: Vec };
const cells = new Map<string, Boulder[]>();
export function obstacle(b: Boulder) {
  for (
    let i = Math.floor((b.p.x - b.r.x - 2) / 8);
    i <= Math.floor((b.p.x + b.r.x + 2) / 8);
    i++
  )
    for (
      let j = Math.floor((b.p.z - b.r.z - 2) / 8);
      j <= Math.floor((b.p.z + b.r.z + 2) / 8);
      j++
    ) {
      const id = i + "," + j;
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id)!.push(b);
    }
}
export function nearby(p: Vec) {
  return cells.get(Math.floor(p.x / 8) + "," + Math.floor(p.z / 8)) ?? [];
}
export function collide(p: Vec, pad: number, slide = false) {
  const before = p.clone();
  for (const b of nearby(p)) {
    const r = b.r.clone().addScalar(pad);
    const dir = new V().subVectors(p, b.p).divide(r);
    if (dir.lengthSq() < 1) p.copy(dir.normalize().multiply(r).add(b.p));
  }
  // On the steep wall a small horizontal step can mean many metres of
  // vertical penetration. Project along the local normal instead of popping up.
  const h = floor(p.x, p.z);
  if (slide && p.y < h + pad * 20) {
    const dx = (floor(p.x + 0.06, p.z) - floor(p.x - 0.06, p.z)) / 0.12;
    const dz = (floor(p.x, p.z + 0.06) - floor(p.x, p.z - 0.06)) / 0.12;
    const n = new V(-dx, 1, -dz);
    const depth = pad + (h - p.y) / n.length();
    if (depth > 0) p.addScaledVector(n.normalize(), depth);
  } else p.y = Math.max(p.y, h + pad);
  return p.clone().sub(before);
}
