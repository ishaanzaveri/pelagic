import { MathUtils, Vector3 } from "three";
export const { clamp, damp, smoothstep, lerp } = MathUtils;
export const V = Vector3;
export type Vec = Vector3;
export const tau = Math.PI * 2;
export const random = (seed: number) => () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
export function direction(yaw: number, pitch = 0) {
  return new V(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch)
  );
}
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
