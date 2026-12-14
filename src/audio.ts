import { cycleSeconds } from "./bubbles";
import { mooringPoint, rules } from "./dive";
import * as T from "three";
import { clamp, type Vec } from "./math";
import { prefs, type Swimmer } from "./swim";
import type { wildlife } from "./wildlife";

// All sources are synthesized locally. The broadband bed is filtered by depth,
// with short envelopes for kicks and reef crackle instead of sampled loops.
export function sound() {
  const ctx = new AudioContext(),
    out = ctx.createGain(),
    filter = ctx.createBiquadFilter();
  out.gain.value = 0;
  out.connect(ctx.destination);
  filter.connect(out);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 9, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  function bed(hz: number) {
    const n = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    n.buffer = noise;
    n.loop = true;
    f.frequency.value = hz;
    g.gain.value = 0;
    n.connect(f).connect(g).connect(filter);
    n.start(0, Math.random() * 6);
    return g.gain;
  }
  const sea = bed(260),
    surf = bed(2400),
    breath = bed(820),
    regulator = bed(1900),
    fins = bed(430);
  function call(
    source: Vec,
    start: number,
    end: number,
    duration: number,
    level: number,
    delay = 0
  ) {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      pan = ctx.createPanner();
    const t = ctx.currentTime + delay;
    pan.positionX.value = source.x;
    pan.positionY.value = source.y;
    pan.positionZ.value = source.z;
    pan.refDistance = 4;
    pan.rolloffFactor = 0.86;
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(0.00001, t);
    gain.gain.linearRampToValueAtTime(level, t + duration * 0.22);
    gain.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    osc.connect(gain).connect(pan).connect(filter);
    osc.start(t);
    osc.stop(t + duration);
  }
  let whale = 4,
    dolphin = 2,
    boat = 1,
    beat = 0,
    reef = 0,
    nextBubble = 0,
    alarm = 0;
  function update(
    camera: T.Camera,
    player: Swimmer,
    fauna: Awaited<ReturnType<typeof wildlife>>,
    t: number
  ) {
    const p = camera.position,
      dir = camera.getWorldDirection(new T.Vector3());
    const ear = ctx.listener,
      now = ctx.currentTime;
    ear.setPosition(p.x, p.y, p.z);
    ear.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0);
    const above = clamp(4 * p.y + 0.54, 0, 1);
    const set = (param: AudioParam, value: number) =>
      param.setTargetAtTime(value, now, 0.14);
    set(out.gain, prefs.volume);
    set(filter.frequency, 1530 + above * 5700);
    set(sea, 0.28 + 0.039 * Math.sin(t * 0.86));
    set(
      surf,
      (0.07 + above * 0.28) *
        (0.58 + 0.24 * Math.sin(t * 1.24) + 0.18 * Math.sin(t * 1.73))
    );
    set(
      breath,
      clamp(1 + player.p.y * 1.55, 0, 1) * (0.26 * Math.sin(t * 1.42) ** 2)
    );
    const submerged = player.p.y < -rules.surface;
    const scuba = player.dive.scuba && submerged;
    const phase = t % cycleSeconds;
    set(
      regulator,
      scuba ? 0.14 * Math.sin(Math.PI * Math.min(1, phase / 1.75)) ** 2 : 0
    );
    if (scuba && phase > 2 && phase < 3.55 && t >= nextBubble) {
      call(
        player.p,
        215 + Math.random() * 160,
        520 + Math.random() * 230,
        0.092,
        0.035
      );
      nextBubble = t + 0.038 + Math.random() * 0.105;
    }
    if (submerged && player.dive.air < 0.18 && t >= alarm) {
      call(p, 684, 684, 0.16, 0.039);
      call(p, 513, 513, 0.16, 0.035, 0.17);
      alarm = t + 5;
    }
    set(fins, player.effort ** 2 * (0.09 + 0.09 * Math.cos(t * 10)));
    if (t > whale) {
      const f = 87 + Math.random() * 54;
      call(fauna.whale.p, f, f * 1.64, 4, 0.16);
      call(fauna.whale.p, f * 2, f * 3.28, 3.3, 0.054, 0.1);
      call(fauna.whale.p, f * 1.52, f * 0.7, 3, 0.12, 3.2);
      whale = t + 22 + Math.random() * 24;
    }
    if (t > dolphin) {
      const pos = fauna.dolphins[Math.floor(Math.random() * 4)].p;
      for (let i = 0; i < 7; i++) call(pos, 2400, 900, 0.022, 0.09, 0.07 * i);
      if (Math.random() < 0.6) call(pos, 1350, 2450, 0.64, 0.044, 0.8);
      dolphin = t + 7 + Math.random() * 9;
    }
    if (t > reef) {
      if (p.y > -19)
        call(
          p
            .clone()
            .add(
              new T.Vector3(Math.random() * 14 - 7, -3, Math.random() * 12 - 6)
            ),
          3500,
          450,
          0.012,
          0.029
        );
      reef = t + 0.04 + Math.random() * 0.62;
    }
    if (t > boat) {
      if (p.length() < 15) call(mooringPoint, 360, 120, 0.48, 0.035);
      boat = t + 2 + Math.random() * 4;
    }
    if (t > beat && fauna.near && !prefs.peaceful) {
      call(p, 78, 48, 0.24, 0.136);
      call(p, 73, 42, 0.19, 0.095, 0.23);
      beat = t + 0.96;
    }
  }
  return { update, pause: () => ctx.suspend(), resume: () => ctx.resume() };
}
