import * as T from "three";
import { V, random } from "./math";
import optics from "./optics.glsl?raw";
import surfaceShader from "./surface.glsl?raw";
import { waveAtlas } from "./atlas";
export const water = {
  clockTime: { value: 0 },
  clarity: { value: 1 },
  oceanMap: { value: waveAtlas() },
};
export type Patch = (shader: T.WebGLProgramParametersWithUniforms) => void;
export function immerse(mat: T.MeshStandardMaterial, key = "", patch?: Patch) {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, water);
    s.vertexShader =
      "varying vec3 pelagicPos;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        `
  #include <project_vertex>
  vec4 wp=vec4(transformed,1.);
  #ifdef USE_INSTANCING
    wp=instanceMatrix*wp;
  #endif
  pelagicPos=(modelMatrix*wp).xyz;`
      );
    s.fragmentShader =
      "varying vec3 pelagicPos;\n" +
      optics +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    outgoingLight=transport(outgoingLight,pelagicPos,.24+.76*max(0.,dot(normal,(viewMatrix*vec4(sun,0.)).xyz)));
    #include <opaque_fragment>`
      );
    patch?.(s);
  };
  return mat;
}
export const material = (color: T.ColorRepresentation, roughness = 0.6) =>
  immerse(new T.MeshStandardMaterial({ color, roughness }));
export function ocean(scene: T.Scene) {
  const sun = new T.DirectionalLight(0xfff6df, 3.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -16,
    right: 16,
    top: 16,
    bottom: -16,
    near: 0.2,
    far: 76,
  });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00018;
  scene.add(sun, sun.target, new T.HemisphereLight(0xc7f7ff, 0x90bad0, 1.68));
  const dome = new T.Mesh(
    new T.SphereGeometry(330, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: water,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        optics +
        `
 varying vec3 dir;
 void main(){vec3 ray=normalize(dir);
 float air=smoothstep(-.1,.09,cameraPosition.y);
 vec3 sky=vec3(0.);
 if(air>0.){
 sky=skyColor(ray);
 // Continue the sea beyond the mesh and silhouette a distant low cay.
 float coast=1.-smoothstep(.21,.45,abs(ray.x+.36));
 float ridge=(.015+.007*sin(ray.x*23.)+.003*sin(ray.x*51.)
    +.009*texture2D(oceanMap,ray.xz*6.).a+.004*texture2D(oceanMap,ray.xz*47.).a)*coast*step(0.,ray.z);
 vec3 land=mix(vec3(.44,.57,.57),vec3(.065,.145,.137)+.122*texture2D(oceanMap,ray.xy*16.).a,smoothstep(.002,.005,ray.y));
 sky=mix(land,sky,smoothstep(ridge-.001,ridge+.001,ray.y));
 sky=mix(vec3(.025,.16,.27),sky,smoothstep(-.002,.001,ray.y));
 }
 vec3 sea=vec3(0.);
 if(air<1.) sea=transport(vec3(0.),cameraPosition+ray*150.,0.);
 gl_FragColor=vec4(mix(sea,sky,air),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    })
  );
  dome.renderOrder = 99; // Let opaque foreground objects reject hidden sky fragments.
  // Copy the opaque pass only for shots at the waterline. This keeps
  // refraction out of the cost of a normal submerged frame.
  const viewport = { value: new T.Vector2() };
  const image = { value: new T.FramebufferTexture(1, 1) };
  const surface = new T.Mesh(
    new T.PlaneGeometry(340, 340, 192, 192).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { ...water, viewport, opaqueScene: image },
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      vertexShader:
        optics +
        `
 varying vec3 p;
 void main(){
    vec3 dense=position*(.055+.945*abs(position)/170.);
    p=(modelMatrix*vec4(dense,1.)).xyz;
    p.y=swell(p.xz);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
      fragmentShader: optics + surfaceShader,
    })
  );
  surface.renderOrder = 1;
  surface.onBeforeRender = (renderer, _, camera) => {
    if (camera.position.y < -0.24) return;
    const { x, y } = renderer.getDrawingBufferSize(viewport.value);
    if (image.value.image.width !== x || image.value.image.height !== y) {
      image.value.dispose();
      image.value = new T.FramebufferTexture(x, y);
      image.value.minFilter = image.value.magFilter = T.LinearFilter;
    }
    renderer.copyFramebufferToTexture(image.value);
  };
  const rng = random(345);
  const plankton = new T.BufferGeometry();
  plankton.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Float32Array.from({ length: 12000 }, () => rng() * 20),
      3
    )
  );
  const motes = new T.Points(
    plankton,
    new T.ShaderMaterial({
      uniforms: water,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform float clockTime;
 varying float alpha;
 void main(){
 vec3 p=mod(position+vec3(clockTime*.046,.06*sin(position.z+clockTime),clockTime*.019)-cameraPosition+10.,20.)-10.;
 gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.);
 alpha=.32*smoothstep(.0,.8,-p.y-cameraPosition.y)*(1.-smoothstep(2.,10.,length(p)))*exp(min(0.,cameraPosition.y)*.038);
 gl_PointSize=clamp((1.+mod(position.x,5.))/-gl_Position.z*2.,1.,6.);
 }`,
      fragmentShader: `varying float alpha;
 void main(){gl_FragColor=vec4(.69,.96,1.,alpha*(1.-smoothstep(.1,.5,length(gl_PointCoord-.5))));}`,
    })
  );
  motes.frustumCulled = false;
  motes.renderOrder = 2;
  scene.add(surface, dome, motes);
  return (cam: T.Camera, time: number) => {
    water.clockTime.value = time;
    const p = cam.position;
    surface.position.set(p.x, 0, p.z);
    dome.position.copy(p);
    sun.target.position.copy(p);
    sun.position.copy(p).add(new V(15, 33, -16.5));
  };
}
