import spots from "./spots.glsl?raw";
import tiger from "./tiger.glsl?raw";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { immerse, type Patch } from "./ocean";

const loader = new GLTFLoader();
type Model = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
const models = new Map<string, Promise<Model>>();
export function model(name: string) {
  if (!models.has(name))
    models.set(
      name,
      loader
        .loadAsync("./models/" + name + ".glb")
        .then((g) => g.scene.children[0] as Model)
    );
  return models.get(name)!;
}
export const species = [
  "tiger-shark",
  "hammerhead-shark",
  "blacktip-reef-shark",
  "bottlenose-dolphin",
  "humpback-whale",
  "green-sea-turtle",
  "whale-shark",
] as const;
export type Species = (typeof species)[number];

// Local +Z runs from tail to nose. Bend the spine and rotate the skin normal
// with the local tangent. Shadow and color passes use the same deformation.
const deformation = `
uniform vec3 swimCycle;
vec3 pose(vec3 v){
 float u=clamp(.5-v.z*.53,0.,1.);
 float a=swimCycle.x, bend=swimCycle.y, power=swimCycle.z;
 #ifdef TURTLE
 float wing=smoothstep(.32,.93,abs(v.x))*smoothstep(-.2,.2,v.z);
 v.y+=wing*(sin(a-wing*.85)*.37+.08);
 v.z+=wing*cos(a)*.17;
 v.y+=sin(a)*.021;
 #else
 #ifdef TIGER
 v.x*=1.+.24*smoothstep(.61,.94,v.z);
 v.y+=smoothstep(.58,.95,v.z)*(-.012-v.y*.16);
 v.z-=smoothstep(.68,.96,v.z)*.044;

 v.y+=.135*(1.-smoothstep(-.94,-.67,v.z))*smoothstep(.02,.2,v.y);
 #endif
 float tail=smoothstep(.56,.98,u);
 float wave=sin(a-5.9*u)*(.024+.24*u*u*u+.065*tail)*power;
 float curve=bend*(u-.36)*(u-.36)*.88;
 #ifdef CETACEAN
 v.y+=wave;
 v.x+=curve;
 #else
 v.x+=wave+curve;
 v.y+=sin(a*.5+v.x)*smoothstep(.25,.5,abs(v.x))*.035*(1.-smoothstep(.38,.61,v.z));
 v.x*=1.+.013*sin(a*1.4)*smoothstep(.16,.28,v.z)*(1.-smoothstep(.3,.5,v.z));
 #endif
 v.z+=tail*(.033*power*(1.+sin(a-5.9)*sin(a-5.9))+.04*abs(bend));
 #endif
 return v;
}`;
export function animal(template: Model, kind: Species, size: number) {
  const mesh = template.clone();
  const mat = (mesh.material = template.material.clone());
  const turtle = kind === "green-sea-turtle",
    mammal = kind === "humpback-whale" || kind === "bottlenose-dolphin";
  const cycle = { value: new T.Vector3(0, 0, 1) };
  const patch: Patch = (s) => {
    s.uniforms.swimCycle = cycle;
    s.vertexShader =
      (turtle ? "#define TURTLE\n" : mammal ? "#define CETACEAN\n" : "") +
      deformation +
      "\n" +
      s.vertexShader
        .replace("#include <begin_vertex>", "vec3 transformed=pose(position);")
        .replace(
          "#include <beginnormal_vertex>",
          `
    #include <beginnormal_vertex>
    vec3 d=(pose(position+vec3(0.,0.,.003))-pose(position))/.003;
    objectNormal.z-=dot(d.xy,objectNormal.xy);
    objectNormal=normalize(objectNormal);`
        );
  };
  const striped = kind === "tiger-shark";
  const spotted = kind === "whale-shark";
  if (striped || spotted) {
    const base = patch;
    const markings: Patch = (s) => {
      base(s);
      s.vertexShader =
        (striped ? "#define TIGER\n" : "") +
        "varying vec3 skin;\n" +
        s.vertexShader.replace(
          "vec3 transformed=pose(position);",
          "skin=position;vec3 transformed=pose(position);"
        );
      s.fragmentShader = s.fragmentShader
        .replace("void main() {", (striped ? tiger : spots) + "\nvoid main() {")
        .replace(
          "#include <map_fragment>",
          "#include <map_fragment>\n " +
            (striped ? "tiger" : "spots") +
            "(diffuseColor.rgb);"
        );
    };
    immerse(mat, kind, markings);
  }
  mat.metalness = 0;
  mat.roughness = 0.62;
  mat.normalScale.setScalar(0.68);
  if (!striped && !spotted) immerse(mat, kind, patch);
  mesh.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
  });
  mesh.customDepthMaterial.onBeforeCompile = (s) => {
    patch(s);
    if (kind === "tiger-shark")
      s.vertexShader = "#define TIGER\n" + s.vertexShader;
  };
  mesh.customDepthMaterial.customProgramCacheKey = () => kind;
  const scale = size / 1.9;
  mesh.scale.set(
    scale * (turtle ? 1 : 0.89),
    scale * (turtle ? 1 : 0.79),
    scale
  );
  mesh.position.y = (mammal ? -0.07 : turtle ? 0 : 0.084) * scale;
  if (mammal) mesh.rotation.x = kind === "humpback-whale" ? 0.34 : 0.17;
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new T.Group();
  group.add(mesh);
  // Dorsal surface of the snout at mesh z=.90, including the tiger's
  // shortened muzzle. Match the small wave and turn offsets in pose().
  function snout() {
    const { x: phase, y: bend, z: power } = cycle.value;
    const y = striped ? -0.033 : kind === "hammerhead-shark" ? -0.074 : -0.022;
    const lateral = 0.024 * Math.sin(phase - 0.136) * power + 0.1 * bend;
    return new T.Vector3(lateral, y, striped ? 0.861 : 0.9)
      .multiply(mesh.scale)
      .add(mesh.position)
      .applyQuaternion(group.quaternion);
  }
  return { group, cycle: cycle.value, snout };
}
