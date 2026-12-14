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
import { collide, floor, nearby } from "./terrain";
import { prefs, type Swimmer } from "./swim";
const rng = random(921),
  { sin, cos } = Math;
type Mode =
  | "cruise"
  | "investigate"
  | "circle"
  | "approach"
  | "close"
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
  rest = 0;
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
  const hero = animal(templates[0], species[0], 4.7);
  scene.add(hero.group);
  const group = new T.Group();
  scene.add(group);
  for (const a of all) group.add(a.rig.group);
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
  function release() {
    if (!candidate || !challenge.holding) return;
    if (!challenge.aligned) {
      miss();
      return;
    }
    challenge.end("Shark redirected");
    candidate.change("redirect");
    candidate.side =
      Math.sign(
        angle(
          Math.atan2(player.p.x - candidate.p.x, candidate.p.z - player.p.z) -
            candidate.yaw
        )
      ) || 1;
    touch = candidate;
    candidate = null;
  }
  function disengage() {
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
      if (a === whale) {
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
        const track = sin(t * 0.052) * 42;
        goal.set(
          track + i * 2.3,
          -2.6 + 2.47 * sin(t * 0.58 + i * 0.7),
          -49 + 10 * cos(0.105 * t) + i * 2
        );
        if (d < 18 && sin(t * 0.17) > 0.14)
          goal
            .copy(player.p)
            .addScaledVector(player.velocity, 2)
            .add(new V(i * 2 - 3, 1.6, -3 - i));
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
      if (a.cooldown <= 0 && d < 21) {
        a.cooldown = 6 + rng() * 8;
        if (rng() < a.interest * prefs.curiosity * (id >= 3 ? 0.39 : 1)) {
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
      if (d > 30 || age > 16) a.change("retreat");
      else if (age > (mode === "circle" ? 6 : 2.8) && d < 11) {
        if (
          rng() <
          (mode === "circle"
            ? a.persistence
            : id < 3
            ? 0.68 + a.confidence
            : 0.28 + a.confidence)
        ) {
          a.change("approach");
        } else a.change(mode === "circle" ? "retreat" : "circle");
      }
    } else if (mode === "approach" || mode === "close" || mode === "bite") {
      goal.copy(player.p).addScaledVector(player.velocity, 0.24);
      goal.y -= 0.12;
      const nose = a.nose.distanceTo(player.p);
      if (mode === "approach") {
        if (nose < 2.15) {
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
            challenge.begin(0.36 + 0.23 * rng());
          }
        } else if (age > 13 || d > 26) a.change("retreat");
      } else if (mode === "close") {
        if (nose > 3.35) {
          challenge.end("Clear of the shark");
          candidate = null;
          a.change("retreat");
        }
      } else if (nose < 0.94 || age > 1.6 || nose > 3.4) {
        if (nose < 0.94 && !prefs.peaceful) {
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
    } else if (
      mode === "redirect" &&
      age < 0.5 &&
      a.nose.distanceTo(player.p) > 1.13
    ) {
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
  function update(dt: number, t: number) {
    group.visible = true;
    hero.group.visible = false;
    if (candidate && !prefs.curiosity) disengage();
    if (challenge.advance(dt)) miss();

    for (const a of all) {
      const { p, goal, length, rig } = a,
        d = p.distanceTo(player.p);
      rig.group.visible = d < 85 * prefs.clarity;
      a.rest += dt;
      if (d > 55 && a.rest < 0.14) continue;
      const step = a.rest * (a.mode === "close" ? 0.26 : 1);
      a.rest = 0;
      a.age += step;
      const heading = direction(a.yaw, a.pitch);
      a.nose.copy(p).addScaledVector(heading, length * 0.49);
      behavior(a, step, t, d);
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
      const clearance = a === whale ? 2.6 : a.shark ? 0.96 : 0.53;
      if (probe.y < floor(probe.x, probe.z) + clearance) steer.y += 1.1;
      for (const b of nearby(probe)) {
        const delta = probe
          .clone()
          .sub(b.p)
          .divide(b.r.clone().addScalar(clearance));
        if (delta.length() < 1.45)
          steer.addScaledVector(delta.normalize(), 1.6);
      }
      for (const other of all) {
        if (other === a || p.distanceToSquared(other.p) > 100) continue;
        const diff = a.nose.clone().sub(other.p);
        const sep = a.space + other.length * 0.42;
        if (diff.length() < sep) steer.addScaledVector(diff.normalize(), 1.5);
      }
      if (
        !close &&
        a.mode !== "bite" &&
        !away &&
        a.mode !== "approach" &&
        a.nose.distanceTo(player.p) < 2.1
      )
        steer.addScaledVector(a.nose.clone().sub(player.p).normalize(), 1.2);
      const rate = a === whale ? 0.23 : away ? 1.18 : a.shark ? 0.62 : 1.25;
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
            ? 0.68
            : 1 + 0.12 * sin(t * 0.48 + a.id)),
        1.9,
        step
      );
      p.addScaledVector(direction(a.yaw, a.pitch), step * a.speed);
      collide(p, clearance);

      // Keep the entire longitudinal axis clear of reef and swimmer.
      const forward = direction(a.yaw, a.pitch);
      for (const k of [-0.37, 0.38]) {
        const point = p.clone().addScaledVector(forward, length * k);
        p.add(collide(point, clearance * 0.64));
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
      p.y = Math.min(p.y, a.shark ? -0.82 : a === whale ? -1.45 : -0.13);
      if (!rig.group.visible) continue;
      rig.group.rotation.set(-a.pitch, Math.PI - a.yaw, a.turn * 0.21, "YXZ");
      a.phase +=
        step *
        (a === whale
          ? 0.79
          : turtles.includes(a)
          ? 1.63
          : 1.32 + 1.47 * a.speed);
      rig.cycle.set(
        a.phase,
        -a.turn * 0.75,
        0.73 + 0.22 * sin(t * 1.32 + a.id) + (away ? 0.28 : 0)
      );
    }
    if (touch && (touch.mode !== "redirect" || touch.age > 0.94)) touch = null;
    if (t - lastBite > 10 && !candidate && !all.some((a) => a.mode === "bite"))
      player.health = Math.min(100, player.health + dt * 0.85);
    player.aim = touch?.nose ?? null;
  }
  return {
    title,
    update,
    release,
    challenge,
    disengage,
    all,
    whale,
    dolphins,
    get near() {
      return !!candidate;
    },
  };
}
