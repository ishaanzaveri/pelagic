import { blood } from "./blood";
import { RedirectChallenge } from "./challenge";
import * as T from "three";
import { animal, model, species, type Species } from "./models";
import {
  angle,
  damp,
  clamp,
  random,
  direction,
  V,
  type Vec,
  tau,
} from "./math";
import { arches, collide, floor, nearby } from "./terrain";
import { prefs, type Swimmer } from "./swim";
const rng = random(921),
  { sin, cos } = Math;
type Mode =
  | "cruise"
  | "investigate"
  | "circle"
  | "approach"
  | "close"
  | "intercept"
  | "bite"
  | "redirect"
  | "retreat";
class Animal {
  mode: Mode = "cruise";
  age = 0;
  cooldown = rng() * 11;
  interest = 0.38 + rng() * 0.58;
  persistence = 0.24 + rng() * 0.45;
  space = 0.78 + rng() * 0.57;
  confidence = 0.1 + rng() * 0.2;
  side = rng() > 0.5 ? 1 : -1;

  yaw: number;
  pitch = 0;
  speed: number;
  turn = 0;
  phase = rng() * tau;
  goal = new V();
  nose = new V();
  visit = 0;
  steering = new V();
  exit: Vec | null = null;
  constructor(
    public rig: ReturnType<typeof animal>,
    public kind: Species,
    public length: number,
    public home: Vec,
    public pace: number,
    public id: number
  ) {
    this.p.copy(home);
    this.yaw = -Math.PI * 0.5 + rng() * Math.PI;
    this.speed = pace;
    this.roam();
  }
  get p() {
    return this.rig.group.position;
  }
  get shark() {
    return this.id < 8;
  }
  change(mode: Mode) {
    this.mode = mode;
    this.age = 0;
  }
  roam() {
    const { home, goal } = this;
    goal
      .copy(home)
      .add(new V(rng() * 46 - 23, rng() * 5 - 2.5, rng() * 24 - 12));
    goal.y = Math.min(-1.25, Math.max(floor(goal.x, goal.z) + 2, goal.y));
  }
}
export async function wildlife(scene: T.Scene, player: Swimmer) {
  const templates = await Promise.all(species.map(model));
  const all: Animal[] = [];
  function add(
    index: number,
    l: number,
    x: number,
    y: number,
    z: number,
    pace: number
  ) {
    const rig = animal(templates[index], species[index], l);
    scene.add(rig.group);
    const a = new Animal(
      rig,
      species[index],
      l,
      new V(x, y, z),
      pace,
      all.length
    );
    all.push(a);
    return a;
  }
  const first = add(0, 4.55, 4, -1.9, -9, 1.14);
  first.yaw = Math.atan2(-4, -9);
  first.change("approach");
  first.side = 1;
  add(0, 4.16, -14, -4.3, -26, 1.06);
  add(0, 4.84, 16, -8, -53, 1.22);
  add(1, 4.28, 10, -5.7, -38, 1.52);
  add(1, 4.62, -10, -12, -70, 1.47);
  for (let i = 0; i < 3; i++)
    add(2, 1.75 + i * 0.15, -6 + 9 * i, -3.7, -16 - i * 13, 1.31);
  const dolphins = Array.from({ length: 4 }, (_, i) =>
    add(3, 2.7 + i * 0.1, -14 + i * 3, -3, -49 + 2 * i, 2.75)
  );
  const whale = add(4, 15.8, -61, -12, -86, 1.69);
  whale.yaw = Math.PI * 0.5;
  const turtles = [
    add(5, 1.13, 5, -3.7, -16, 0.48),
    add(5, 1.22, -9, -5.2, -36, 0.52),
  ];
  // The passing filter feeder never participates in the redirect challenge.
  const visitor = add(6, 8.6, 0, -10, -320, 1.55);
  visitor.cooldown = Math.random() < 0.12 ? 18 : 180 + Math.random() * 420;
  visitor.rig.group.visible = false;
  visitor.side = Math.random() < 0.5 ? 1 : -1;
  function passage(dt: number) {
    if (visitor.visit > 0) {
      visitor.visit -= dt;
      if (visitor.visit <= 0) {
        if (visitor.p.distanceTo(player.p) < 55) visitor.visit = 5;
        else {
          visitor.rig.group.visible = false;
          visitor.cooldown = 360 + Math.random() * 540;
          visitor.p.copy(visitor.home);
          visitor.side = Math.random() < 0.5 ? 1 : -1;
        }
      }
      return;
    }
    visitor.cooldown -= dt;
    if (visitor.cooldown > 0 || player.p.z > -50 || player.p.y < -36) return;
    const side = visitor.side;
    const z = Math.min(-68, player.p.z - 7);
    const y = Math.min(-5, player.p.y - 1);
    visitor.p.set(player.p.x - 48 * side, y, z);
    visitor.yaw = (side * Math.PI) / 2;
    visitor.pitch = visitor.turn = 0;
    visitor.steering.set(side, 0, 0);
    visitor.goal.set(player.p.x + 180 * side, y, z);
    visitor.visit = 76;
  }
  const hero = animal(templates[0], species[0], 4.7);
  scene.add(hero.group);
  const group = new T.Group();
  scene.add(group);
  for (const a of all) group.add(a.rig.group);
  const plume = blood(scene);
  const challenge = new RedirectChallenge();
  let candidate: Animal | null = null,
    touch: Animal | null = null,
    lastBite = -20;
  function miss() {
    if (!candidate) return;
    candidate.change("bite");
    challenge.end("Missed the redirect");
    candidate = null;
  }
  function redirect() {
    if (!candidate || !challenge.ready) return;
    const a = candidate;
    const yaw = Math.atan2(a.p.x - player.p.x, player.p.z - a.p.z);
    const side = Math.sign(angle(yaw - player.bearing)) || 1;
    player.aim = { yaw, side, point: a.nose.clone() };
    a.side = -side;
    a.change("intercept");
    touch = a;
    candidate = null;
    challenge.end("Reaching for the shark");
  }
  const pushTime = 0.58;
  // Guide the nose into the palm, then sweep it away in an arc. Corrections
  // are speed limited and terrain and diver collisions still take priority.
  function meetHand(a: Animal, step: number, snout: Vec) {
    const aim = player.aim!;
    const pushing = a.mode === "redirect";
    const sweep = pushing ? Math.min(1, a.age / pushTime) : 0;
    const point = player.p
      .clone()
      .addScaledVector(
        direction(aim.yaw + aim.side * sweep * 0.69),
        1 - 0.31 * sweep
      );
    point.y += 0.04 - 0.18 * sweep;
    const delta = point.sub(a.p).sub(snout);
    const speed = pushing ? 2.65 : Math.max(1.9, a.pace * 1.7);
    a.p.add(delta.clampLength(0, step * speed));
  }
  function followHand(a: Animal, snout: Vec) {
    const aim = player.aim!;
    aim.point.copy(a.p).add(snout);
    if (a.mode === "intercept") {
      if (
        a.age >= 0.18 &&
        aim.point.distanceTo(player.p) <= 1.035 &&
        player.palm().distanceTo(aim.point) < 0.1
      ) {
        a.change("redirect");
        challenge.end("Shark redirected");
        return;
      }
      if (a.age < 2.6) return;
      a.change("retreat");
      challenge.end("Clear of the shark");
    } else if (a.mode === "redirect" && a.age < pushTime) return;
    touch = null;
    player.aim = null;
  }
  function disengage() {
    plume.advance(4);
    for (const a of all)
      if (a.shark && a.mode !== "cruise") {
        a.change("retreat");
      }
    candidate = touch = null;
    player.aim = null;
    challenge.end();
  }
  function title(t: number) {
    group.visible = false;
    hero.group.visible = true;
    hero.group.position.set(
      0.12 + 0.61 * cos(0.195 * t),
      -3.45 + 0.22 * sin(0.47 * t),
      -23.94 + 0.25 * sin(0.22 * t)
    );
    hero.group.rotation.set(
      0.012 * sin(t),
      -1.36 + 0.105 * sin(0.27 * t),
      0.04 * sin(0.54 * t),
      "YXZ"
    );
    hero.cycle.set(t * 2.58, 0, 0.73);
  }
  function behavior(a: Animal, dt: number, t: number, d: number) {
    const { goal, p, mode, age, id } = a;
    if (!a.shark) {
      if (a === visitor) return;
      a.cooldown -= dt;
      a.visit = Math.max(0, a.visit - dt);
      if (a === whale) {
        // A broadside pass at the wall. Break away before starting another.
        if (a.cooldown <= 0 && d < 55 && player.p.z < -52) {
          a.visit = 34;
          a.cooldown = 89;
          a.side = Math.sign(player.p.x - p.x) || 1;
        }
        if (a.visit > 0) {
          const passed = a.side * (p.x - player.p.x) > -6;
          goal.set(
            player.p.x + a.side * (passed ? 36 : 6),
            clamp(player.p.y - 2, -32, -4),
            Math.min(-77, player.p.z - 10)
          );
        } else
          goal.set(
            105 * cos(t * 0.018 + 0.34),
            -11 + 9.65 * cos(t * 0.058 - 3.77),
            -88 + 9 * sin(t * 0.037)
          );
      } else if (turtles.includes(a)) {
        if (cos(t * 0.1 + id) > 0.84) goal.y = -0.14;
        else if (p.distanceTo(goal) < 1.6 || goal.y > -0.2) a.roam();
      } else {
        const i = dolphins.indexOf(a);
        if (a.cooldown <= 0 && d < 44 && player.p.y > -20) {
          a.visit = 25 + i * 2;
          a.cooldown = 56 + i * 3;
        }
        if (a.visit > 0 && player.p.y > -23) {
          // Fall into formation alongside a moving diver and orbit at rest.
          const swimming = player.velocity.length() > 0.75;
          const theta = swimming
            ? player.bearing + (i % 2 ? -1 : 1) * 1.18
            : Math.atan2(p.x - player.p.x, player.p.z - p.z) + 0.87;
          goal
            .copy(player.p)
            .addScaledVector(player.velocity, 1.6)
            .addScaledVector(direction(theta), (swimming ? 4 : 7.5) + i * 0.81);
          goal.y = clamp(
            player.p.y + 0.9 * sin(t * 0.94 + i * 2.3),
            -20,
            -0.65
          );
        } else
          goal.set(
            sin(t * 0.052) * 42 + i * 2.3,
            -2.6 + 2.47 * sin(t * 0.58 + i * 0.7),
            -49 + 10 * cos(0.105 * t) + i * 2
          );
      }
      return;
    }
    if (
      prefs.curiosity === 0 &&
      !["cruise", "redirect", "retreat"].includes(mode)
    ) {
      a.change("cruise");
      a.roam();
      return;
    }
    a.cooldown -= dt;
    if (mode === "cruise") {
      if (p.distanceTo(goal) < 3 || age > 27) {
        a.roam();
        a.age = 0;
      }
      if (a.cooldown <= 0 && d < (id >= 3 ? 31 : 21)) {
        a.cooldown = 6 + rng() * 8;
        if (rng() < (id >= 3 ? 0.96 : a.interest) * prefs.curiosity) {
          a.change("investigate");
          a.side = rng() > 0.5 ? 1 : -1;
        }
      }
    } else if (mode === "investigate" || mode === "circle") {
      const bearing =
        Math.atan2(p.x - player.p.x, player.p.z - p.z) + a.side * 1.02;
      goal
        .copy(player.p)
        .addScaledVector(direction(bearing), mode === "circle" ? 6 : 4.5);
      goal.y = Math.min(-1, goal.y - 0.34);
      if (d > 36 || age > 20) a.change("retreat");
      else if (age > (mode === "circle" ? 6 : 2.8) && d < 11) {
        if (
          rng() <
          (mode === "circle"
            ? a.persistence
            : id < 3
            ? 0.68 + a.confidence
            : 0.75 + a.confidence)
        ) {
          a.change("approach");
        } else a.change(mode === "circle" ? "retreat" : "circle");
      }
    } else if (mode === "approach" || mode === "close" || mode === "bite") {
      goal.copy(player.p).addScaledVector(player.velocity, 0.24);
      goal.y -= 0.12;
      const nose = a.nose.distanceTo(player.p);
      if (mode === "approach") {
        const eta = (nose - 1.05) / a.pace;
        if (eta < challenge.duration + challenge.warning) {
          if (
            candidate ||
            touch ||
            t - lastBite < 5 ||
            all.some((other) => other.mode === "bite")
          ) {
            a.change("retreat");
          } else {
            candidate = a;
            a.change("close");
            challenge.begin(eta);
          }
        } else if (age > 13 || d > 26) a.change("retreat");
      } else if (mode === "close") {
        // A diver swimming straight at the shark can close the gap faster
        // than the predicted arrival. Show the input before contact.
        if (nose < 3) challenge.open();
        if (nose < 0.8 && a.age > 0.8) miss();
        else if (nose > 2 + a.pace * (challenge.duration + challenge.warning)) {
          challenge.end("Clear of the shark");
          candidate = null;
          a.change("retreat");
        }
      } else if (nose < 0.94 || age > 1.6 || nose > 3.4) {
        if (nose < 0.94 && !prefs.peaceful) {
          plume.hit(player.p, a.nose);
          player.hurt = 1;
          player.health -= 20;
          player.velocity.addScaledVector(direction(a.yaw, a.pitch), 0.86);
          lastBite = t;
          challenge.end("Shark bite  ·  −20 health");
        } else
          challenge.end(
            prefs.peaceful ? "Missed  ·  Peaceful mode" : "Clear of the shark"
          );
        a.change("retreat");
      }
    } else if (mode === "intercept") {
      goal.copy(player.p);
    } else {
      goal
        .copy(p)
        .addScaledVector(
          direction(a.yaw + a.side * (age < 1.8 ? 1.84 : 0.31)),
          8
        );
      goal.y = p.y - 0.54;
      if (age > (mode === "redirect" ? 3.1 : 4.5)) {
        if (mode === "redirect" && rng() < a.persistence * 0.62)
          a.change("circle");
        else {
          a.change("cruise");
          a.cooldown = 22 + rng() * 29;
          a.roam();
        }
      }
    }
  }
  // A long shark cannot turn broadside between the pillars. Commit to one
  // exit until the tail clears, even when the diver swims back through it.
  function guidePassage(a: Animal, heading: Vec) {
    if (!a.shark || a.length < 3) return;
    const { p } = a;
    if (
      a.exit &&
      (Math.abs(p.z - a.exit.z) < 1 || Math.abs(p.x - a.exit.x) > 3)
    )
      a.exit = null;
    if (a.exit || a === candidate || a.mode === "bite") return;
    for (const center of arches) {
      if (
        Math.abs(p.x - center.x) > 1.5 ||
        Math.abs(p.z - center.z) > 3.2 ||
        p.y > center.y + 3.1
      )
        continue;
      const sign = Math.sign(heading.z) || 1;
      a.exit = center.clone();
      a.exit.z += sign * (3.5 + a.length * 0.5);
      a.exit.y = floor(center.x, a.exit.z) + 1.55;
      if (a === touch) {
        touch = null;
        player.aim = null;
        challenge.end("Clear of the shark");
      }
      a.change("cruise");
      a.cooldown = 8;
      a.goal.copy(a.exit).add(new V(0, 0, sign * 5));
      break;
    }
  }
  function update(dt: number, t: number) {
    group.visible = true;
    hero.group.visible = false;
    if (candidate && !prefs.curiosity) disengage();
    passage(dt);
    plume.advance(dt);
    if (challenge.advance(dt)) miss();

    for (const a of all) {
      const { p, goal, length, rig } = a,
        d = p.distanceTo(player.p);
      if (a === visitor && a.visit <= 0) continue;
      rig.group.visible = d < 85 * prefs.clarity;
      const step = dt;
      a.age += step;
      const heading = direction(a.yaw, a.pitch);
      a.nose.copy(p).addScaledVector(heading, length * 0.49);
      guidePassage(a, heading);
      if (!a.exit) behavior(a, step, t, d);
      const close = a.mode === "close";
      const away = a.mode === "redirect" || a.mode === "retreat";
      const steer = goal.clone().sub(p).normalize();
      if (!a.shark)
        steer.y = clamp(
          (goal.y - p.y) * (a === whale ? 0.15 : 0.56),
          -0.46,
          0.46
        );
      const probe = a.nose.clone().addScaledVector(heading, 1.3);
      const clearance =
        a === whale
          ? 2.6
          : a === visitor
          ? 1.7
          : a.shark
          ? Math.min(0.96, a.length * 0.26)
          : 0.53;
      steer.y += clamp(
        floor(probe.x, probe.z) + clearance + 0.6 - probe.y,
        0,
        1.1
      );
      for (const b of nearby(probe)) {
        const delta = probe
          .clone()
          .sub(b.p)
          .divide(b.r.clone().addScalar(clearance));
        const weight = clamp((1.45 - delta.length()) * 3, 0, 1.6);
        if (weight) steer.addScaledVector(delta.normalize(), weight);
      }
      for (const other of all) {
        if (other === a || p.distanceToSquared(other.p) > 100) continue;
        const diff = a.nose.clone().sub(other.p);
        const sep = a.space + other.length * 0.42;
        const push = clamp((sep - diff.length()) * 2, 0, 1.5);
        if (push) steer.addScaledVector(diff.normalize(), push);
      }
      if (
        !close &&
        a.mode !== "bite" &&
        !away &&
        a.mode !== "approach" &&
        a.nose.distanceTo(player.p) < 2.1
      )
        steer.addScaledVector(a.nose.clone().sub(player.p).normalize(), 1.2);
      if (a === touch && player.aim) {
        const yaw = player.aim.yaw + Math.PI;
        steer.copy(
          direction(yaw + (away ? a.side * 1.3 : 0), away ? -0.16 : 0)
        );
      }
      if (a.exit) {
        // Follow the slope at the mouth instead of forcing the snout into sand.
        const ahead = p.z + Math.sign(a.exit.z - p.z) * 1.6;
        steer.set(
          clamp(a.exit.x - p.x, -0.36, 0.36),
          clamp((floor(a.exit.x, ahead) + 1.6 - p.y) / 1.6, -0.4, 0.46),
          Math.sign(a.exit.z - p.z)
        );
      }
      // Filter discontinuous avoidance cues, keeping a lunge responsive.
      if (!a.shark) {
        a.steering.lerp(steer, 1 - Math.exp(-step * 4.6));
        steer.copy(a.steering);
      }
      const rate =
        a === whale
          ? 0.23
          : a === visitor
          ? 0.32
          : away
          ? 1.18
          : a.shark
          ? a.mode === "approach"
            ? 1.1
            : 0.72
          : turtles.includes(a)
          ? 0.68
          : 1.25;
      const err = angle(Math.atan2(steer.x, -steer.z) - a.yaw);
      a.turn = damp(a.turn, clamp(err * 1.7, -rate, rate), 3.2, step);
      a.yaw += a.turn * step;
      a.pitch = damp(
        a.pitch,
        clamp(Math.atan2(steer.y, Math.hypot(steer.x, steer.z)), -0.52, 0.58),
        1.8,
        step
      );
      a.speed = damp(
        a.speed,
        a.pace *
          (a.mode === "bite"
            ? 2.1
            : away
            ? 1.38
            : close
            ? clamp(
                (a.nose.distanceTo(player.p) - 1.05) /
                  (Math.max(0.1, challenge.remaining) * a.pace),
                0.72,
                1.15
              )
            : 1 + 0.12 * sin(t * 0.48 + a.id)),
        1.9,
        step
      );
      rig.group.rotation.set(-a.pitch, Math.PI - a.yaw, a.turn * 0.21, "YXZ");
      const snout = a === touch ? rig.snout() : null;
      if (snout) meetHand(a, step, snout);
      else p.addScaledVector(direction(a.yaw, a.pitch), step * a.speed);

      // In the passage, lift along Y rather than letting the slope normal
      // push the shark sideways into a pillar.
      const slide = !a.exit;
      collide(p, clearance, slide);

      // Keep the entire longitudinal axis clear of reef and swimmer.
      const forward = direction(a.yaw, a.pitch);
      for (const k of [-0.37, 0.38]) {
        const point = p.clone().addScaledVector(forward, length * k);
        p.add(collide(point, clearance * 0.64, slide));
      }
      // Resolve the closest point on a capsule to protect the mid-body too.
      const along = clamp(
        player.p.clone().sub(p).dot(forward),
        -length * 0.36,
        length * 0.38
      );
      const awayFromDiver = p
        .clone()
        .addScaledVector(forward, along)
        .sub(player.p);
      const penetration = length * 0.103 + 0.3 - awayFromDiver.length();
      if (penetration > 0)
        p.addScaledVector(awayFromDiver.normalize(), penetration);
      p.y = Math.min(
        p.y,
        a.shark ? -0.82 : a === whale || a === visitor ? -1.45 : -0.13
      );
      if (snout) followHand(a, snout);
      if (!rig.group.visible) continue;
      a.phase +=
        step *
        (a === whale
          ? 0.79
          : a === visitor
          ? 1.48
          : turtles.includes(a)
          ? 1.63
          : 1.32 + 1.47 * a.speed);
      rig.cycle.set(
        a.phase,
        -a.turn * 0.75,
        0.73 + 0.22 * sin(t * 1.32 + a.id) + (away ? 0.28 : 0)
      );
    }
    if (t - lastBite > 10 && !candidate && !all.some((a) => a.mode === "bite"))
      player.health = Math.min(100, player.health + dt * 0.85);
  }
  return {
    title,
    update,
    redirect,
    challenge,
    disengage,
    all,
    whale,
    visitor,
    dolphins,
    get near() {
      return !!candidate;
    },
  };
}
