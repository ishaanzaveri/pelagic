import * as T from "three";
import { random, type Vec } from "./math";

// A single, short-lived cloud. The bite cooldown is longer than its lifetime.
export function blood(scene: T.Scene) {
  const rng = random(476);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 72 * 3 }, () => rng() - 0.5),
      3
    )
  );
  const age = { value: 5 };
  const mist = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { age },
      vertexShader: `
    uniform float age;
    varying float opacity;
    varying float seed;
    void main() {
      seed=position.z*13.;
      vec3 q=position*(.23+.71*sqrt(age));
      q.x+=age*(.14+.07*sin(seed+age));
      q.y+=age*(.087+.06*sin(seed*2.+age));
      vec4 eye=modelViewMatrix*vec4(q,1.);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp((110.+age*118.)*(1.+position.x)/max(1.,-eye.z),1.,185.);
      opacity=.52*(1.-smoothstep(.06,3.8,age))*smoothstep(.2,1.,-eye.z);
    }`,
      fragmentShader: `
    varying float seed;
    varying float opacity;
    void main(){
      vec2 p=gl_PointCoord-.5;
      p+=.044*sin(16.*p.yx+seed);
      float density=1.-smoothstep(.01,.47,length(p));
      gl_FragColor=vec4(.44+.16*sin(seed),.038,.067,opacity*density*density);
    }`,
    })
  );
  mist.renderOrder = 3;
  mist.visible = false;
  scene.add(mist);
  return {
    hit(p: Vec, nose: Vec) {
      mist.position.copy(p).lerp(nose, 0.32);
      age.value = 0;
      mist.visible = true;
    },
    advance(dt: number) {
      age.value += dt;
      if (age.value >= 3.8) mist.visible = false;
    },
  };
}
