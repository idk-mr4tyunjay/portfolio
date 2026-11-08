export const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
export const easeRange = (value: number, start: number, end: number) => {
  const t = clamp01((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

/** Absolute scroll positions make every transition reversible, including anchor jumps. */
export function descentState(progress: number, reduced: boolean) {
  const p = clamp01(progress);
  return {
    mountain: 1 - easeRange(p, 0.38, 0.88),
    white: easeRange(p, 0.4, 0.9),
    copy: 1 - easeRange(p, 0.05, 0.3),
    fall: reduced ? 0 : easeRange(p, 0.15, 0.85),
    pullback: reduced ? 0 : easeRange(p, 0.05, 0.65),
  };
}
