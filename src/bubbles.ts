import * as T from "three";
import { V, random } from "./math";

export const cycleSeconds = 4.4;
export function bubbles(scene: T.Scene) {
  const rng = random(719);
  const capacity = 120,
    positions = new Float32Array(capacity * 3),
    sizes = new Float32Array(capacity);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setAttribute("size", new T.BufferAttribute(sizes, 1));
  const plume = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
   attribute float size;
   varying float visibility;
   void main(){
     vec4 mv=modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*mv;
     gl_PointSize=clamp(1250.*size/max(.1,-mv.z),1.,40.);
     visibility=smoothstep(0.,.2,-position.y)*exp(.028*min(position.y,0.));
   }`,
      fragmentShader: `
    varying float visibility;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float radius=length(p);
      float rim=smoothstep(.27,.44,radius)*(1.-smoothstep(.44,.5,radius));
      float shine=1.-smoothstep(.02,.17,length(p+vec2(.14,.23)));
      gl_FragColor=vec4(mix(vec3(.55,.89,.98),vec3(1.),shine),visibility*(.44*rim+.88*shine));
    }`,
    })
  );
  plume.frustumCulled = false;
  plume.renderOrder = 3;
  scene.add(plume);
  const particles = Array.from({ length: capacity }, () => ({
    p: new V(),
    life: 0,
    r: 0,
  }));
  let next = 0,
    budget = 0;
  return (source: T.Object3D, dt: number, phase: number, enabled: boolean) => {
    if (!enabled) {
      if (plume.visible) for (const particle of particles) particle.life = 0;
      plume.visible = false;
      budget = 0;
      return;
    }
    plume.visible = true;
    if (phase > 2 && phase < 3.55) budget += dt * 32;
    while (budget >= 1) {
      const particle = particles[next++ % capacity];
      source.getWorldPosition(particle.p);
      particle.p.x += rng() * 0.08 - 0.04;
      particle.r = 0.005 + rng() ** 2 * 0.016;
      particle.life = 4;
      budget--;
    }
    let count = 0;
    for (const [i, particle] of particles.entries()) {
      if (particle.life <= 0) continue;
      const { p, r } = particle;
      particle.life -= dt;
      p.x += dt * (0.14 + 0.19 * Math.cos(i + particle.life * 6));
      p.z += dt * 0.19 * Math.sin(i + particle.life * 5);
      p.y += dt * (0.49 + 24 * r);
      if (p.y > 0) {
        particle.life = 0;
        continue;
      }
      p.toArray(positions, 3 * count);
      sizes[count++] = r * Math.min(1, particle.life * 2);
    }
    geometry.setDrawRange(0, count);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.size.needsUpdate = true;
  };
}
