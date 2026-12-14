import * as T from "three";
import { angle, clamp, damp, direction, V } from "./math";
import { collide, floor } from "./terrain";
import { Dive, mooringPoint } from "./dive";
import { bubbles, cycleSeconds } from "./bubbles";
import { diver, type Reach } from "./diver";
import { held, pad, touch } from "./input";
export const prefs = {
  quality: touch ? 0 : 2,
  resolution: 1,
  distance: 3.68,
  fov: 60,
  sensitivity: 1,
  clarity: 1,
  volume: 0.5,
  peaceful: false,
  curiosity: 1,
};
export function swim(scene: T.Scene, camera: T.PerspectiveCamera) {
  const { body, animate, equip, regulator, finSamples, poseArms, palm } =
    diver(scene);
  const plume = bubbles(scene);
  const p = body.position,
    velocity = new V();
  const dive = new Dive();
  const state = {
    dive,
    finSamples,
    palm,
    p,
    velocity,
    body,
    yaw: 0,
    pitch: -0.12,
    bearing: 0,
    free: false,
    headingPitch: 0,
    aim: null as Reach | null,
    hurt: 0,
    health: 100,
    effort: 0,
  };
  let tilt = 0,
    roll = 0,
    twist = 0,
    orbitOffset = 0,
    framing = 0,
    distance = prefs.distance;
  function reset() {
    dive.launch();
    p.set(0, -1.72, 0);
    velocity.set(0, 0, 0);
    Object.assign(state, {
      yaw: 0,
      pitch: -0.12,
      bearing: 0,
      health: 100,
      free: false,
      hurt: 0,
      aim: null,
    });
    tilt = roll = twist = orbitOffset = framing = 0;
    body.rotation.set(0, 0, 0);
  }
  reset();
  function update(dt: number, t: number) {
    const steer = clamp(
      pad.steer + +held("KeyD", "ArrowRight") - +held("KeyA", "ArrowLeft"),
      -1,
      1
    );
    const vertical =
      +(pad.rise || held("Space")) -
      +(pad.descend || held("ControlLeft", "ControlRight", "KeyQ"));
    const forward = pad.swim || held("KeyW", "ArrowUp"),
      fast = pad.power || held("ShiftLeft", "ShiftRight");
    state.hurt = Math.max(0, state.hurt - dt * 1.4);
    if (state.free) state.bearing += steer * dt * 1.45;
    else state.yaw += steer * dt * 1.45;
    const turn = state.free ? 0 : angle(state.yaw - state.bearing);
    state.bearing += clamp(turn * 4, -3, 3) * dt;
    const active = !state.aim && (forward || !!vertical);
    state.effort = active ? (fast ? 1 : 0.69) : 0.13;
    const pulse = animate(
      dt,
      t,
      state.effort,
      angle(state.yaw - state.bearing),
      state.hurt
    );
    equip(dive.scuba);
    if (!state.free) state.headingPitch = state.pitch;
    const pitch = vertical
      ? (forward ? 0.73 : 1.21) * vertical
      : state.headingPitch;
    const axis = direction(state.bearing, pitch);
    if (!forward && vertical) axis.set(0, vertical, 0);
    if (active)
      velocity.addScaledVector(
        axis,
        dt * (dive.scuba ? 0.77 : 1) * (fast ? 4.1 : 2.02) * (1 + 0.25 * pulse)
      );
    const brake = !!state.aim || pad.brake || held("KeyS", "ArrowDown");
    velocity.multiplyScalar(
      Math.exp(-dt * (brake ? 4 : 0.27 + 0.39 * velocity.length()))
    );
    if (!dive.scuba)
      velocity.y += dt * (0.024 + 0.13 * Math.exp(-Math.abs(p.y) * 1.6));
    p.addScaledVector(velocity, dt);
    p.x += 0.045 * dt * sin(t * 0.32 + p.z * 0.1);
    p.z += 0.031 * dt * cos(t * 0.5 + p.x * 0.15);
    if (Math.hypot(p.x, p.z) > 235)
      p.addScaledVector(
        new V(-p.x, 0, -p.z).normalize(),
        dt * clamp((Math.hypot(p.x, p.z) - 235) * 0.27, 0, 5)
      );
    const desired = active
      ? pitch
      : clamp(velocity.y * 0.49, -0.75, 0.75) + 0.086 * sin(t * 1.2);
    tilt = damp(tilt, p.y > -0.42 && desired > 0 ? 0 : desired, 4, dt);
    roll = damp(
      roll,
      clamp(-turn * 0.53, -0.47, 0.47) + 0.055 * pulse + state.hurt * 0.34,
      5,
      dt
    );
    // Turn into the pass without changing the swimmer's navigation heading.
    const aim = state.aim;
    twist = damp(
      twist,
      aim ? angle(aim.yaw - aim.side * 0.39 - state.bearing) : 0,
      aim ? 11 : 4,
      dt
    );
    body.rotation.set(tilt, -state.bearing - twist, roll, "YXZ");
    // Move the whole swimmer out of contact, then slide along the surface.
    // Repeat for corners where moving one blade can press the other into rock.
    const samples = finSamples();
    const top = -0.145 + 0.044 * sin(t * 1.25 + p.x * 0.72 + p.z * 1.23);
    for (let pass = 0; pass < 4; pass++) {
      const start = p.clone();
      for (const offset of samples) {
        const hit = collide(p.clone().add(offset), 0.165, true);
        p.add(hit);
      }
      collide(p, 0.51, true);
      dive.limitAscent(p, velocity);
      dive.limitDepth(p, velocity);
      if (p.y > top) {
        p.y = top;
        velocity.y = Math.min(0, velocity.y);
      }
      const normal = p.clone().sub(start);
      if (normal.lengthSq() < 1e-8) break;
      normal.normalize();
      velocity.addScaledVector(normal, -Math.min(0, velocity.dot(normal)));
    }
    const follow = Math.max(0, Math.cos(state.yaw - state.bearing));
    const focus = p.clone().add(new V(0, 0.23 * Math.cos(state.pitch), 0));
    focus.addScaledVector(
      direction(state.yaw + Math.PI / 2),
      0.24 * follow * state.effort
    );
    focus.addScaledVector(
      direction(state.bearing, tilt),
      -0.48 * Math.abs(Math.sin(state.pitch))
    );
    // A brief side view makes the palm visible. Free look keeps full control.
    const frame = aim && !state.free ? aim : null;
    framing = damp(framing, frame ? 1 : 0, frame ? 6 : 3, dt);
    orbitOffset = damp(
      orbitOffset,
      frame ? angle(frame.yaw - frame.side * 1.17 - state.yaw) : 0,
      frame ? 6 : 3,
      dt
    );
    focus.addScaledVector(direction(state.bearing + twist), framing * 0.61);
    const viewYaw = state.yaw + orbitOffset;
    const ray = direction(
      viewYaw,
      state.pitch * (1 - framing) - 0.085 * framing
    ).negate();
    const maxDist = prefs.distance * (1 - 0.22 * framing);
    // Flatten the boom near the bottom before resorting to a tight zoom.
    const clearance = focus.y - floor(focus.x, focus.z) - 0.22;
    if (-ray.y * maxDist > clearance)
      ray
        .copy(direction(viewYaw, Math.asin(clamp(clearance / maxDist, 0, 1))))
        .negate();
    let limit = maxDist;
    const probe = new V();
    for (let d = 0.25; d < maxDist; d += 0.14) {
      probe.copy(focus).addScaledVector(ray, d);
      if (collide(probe, 0.19).lengthSq() > 0.00001) {
        limit = Math.max(0.91, d - 0.15);
        break;
      }
    }
    distance = Math.min(limit, damp(distance, limit, 6, dt));
    camera.position.copy(focus).addScaledVector(ray, distance);
    camera.position.y += 0.026 * sin(t * 1.6);
    collide(camera.position, 0.16);
    if (distance < 1.94) camera.position.y += 0.41 * (1.94 - distance);
    camera.lookAt(focus);
    plume(regulator, dt, t % cycleSeconds, dive.scuba && p.y < -0.45);
  }
  function onDeck(t: number) {
    p.copy(mooringPoint);
    p.y = 1.43 + 0.068 * sin(t * 1.26);
    p.z -= 2.18;
    velocity.set(0, 0, 0);
    state.effort = 0;
    body.rotation.set(Math.PI / 2, 0.92, 0.02 * sin(t * 0.88), "YXZ");
    animate(0, t, 0, 0, 0, true);
    equip(dive.scuba);
    plume(regulator, 0, 0, false);
    const fov = Math.tan((camera.fov * Math.PI) / 360);
    camera.position
      .copy(p)
      .add(new V(1.25 / fov, 0.7 + 0.03 * sin(t), -1.28 / fov));
    const framing = Math.min(1.14, camera.aspect * 0.6);
    camera.lookAt(p.clone().add(new V(framing, 0.01, framing)));
  }
  return { state, update, reset, onDeck, poseArms };
}
const { sin, cos } = Math;
export type Swimmer = ReturnType<typeof swim>["state"];
