import * as T from "three";
import { random, lerp } from "./math";
// Tileable wave slopes, focused light (ray density), and multiscale noise.
export function waveAtlas() {
  const size = 512,
    count = size * size,
    pixels = new Uint8Array(count * 4);
  const rng = random(83),
    height = new Float32Array(count),
    noise = new Float32Array(count);
  const at = (x: number, y: number) => (y & 511) * size + (x & 511);
  for (let f = 2; f <= 128; f *= 2) {
    const tile = Float32Array.from({ length: f * f }, () => rng() - 0.5);
    function sample(x: number, y: number) {
      return tile[(y % f) * f + (x % f)];
    }
    const ease = (x: number) => x * x * (3 - 2 * x);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const a = (x * f) / size,
          b = (y * f) / size,
          i = Math.floor(a),
          j = Math.floor(b),
          u = ease(a - i),
          v = ease(b - j);
        const n =
          (sample(i, j) * (1 - u) + sample(i + 1, j) * u) * (1 - v) +
          (sample(i, j + 1) * (1 - u) + sample(i + 1, j + 1) * u) * v;
        noise[at(x, y)] += (n * 1.25) / Math.sqrt(f);
        if (f <= 32) height[at(x, y)] += n * (f === 16 ? 1 : 0.32);
      }
  }
  const dx = new Float32Array(count),
    dy = new Float32Array(count);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      dx[at(x, y)] = (height[at(x + 1, y)] - height[at(x - 1, y)]) * 185;
      dy[at(x, y)] = (height[at(x, y + 1)] - height[at(x, y - 1)]) * 185;
    }
  const focus = new Float32Array(count);
  for (let y = 0; y < size; y += 0.5)
    for (let x = 0; x < size; x += 0.5) {
      const i = at(x, y),
        j = at(x + 1, y),
        k = at(x, y + 1),
        l = at(x + 1, y + 1);
      const bend = (a: Float32Array) =>
        lerp(lerp(a[i], a[j], x % 1), lerp(a[k], a[l], x % 1), y % 1);
      focus[at(Math.floor(x + bend(dx)), Math.floor(y + bend(dy)))] += 0.25;
    }
  const byte = (x: number) => Math.max(0, Math.min(255, x));
  for (let i = 0; i < count; i++) {
    pixels[4 * i] = byte(
      (focus[i] * 2 +
        focus[(i + 1) % count] +
        focus[(i + size) % count] +
        focus[(i + count - 1) % count] +
        focus[(i + count - size) % count]) *
        7
    );
    pixels[4 * i + 1] = byte(128 + dx[i] * 5);
    pixels[4 * i + 2] = byte(128 + dy[i] * 5);
    pixels[4 * i + 3] = byte(128 + noise[i] * 206);
  }
  const t = new T.DataTexture(pixels, size, size);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipMapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
