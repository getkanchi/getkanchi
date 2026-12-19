/**
 * The hero's band: where a measurement usually is, with Kanchi's line running through it, as in
 * the mark. One description serves both drawings: the static SVG that every visitor gets first
 * (and keeps, without WebGL or with reduced motion), and the shader in src/scripts/ribbon.ts,
 * which starts from the same moment, so one fades into the other without a jump.
 *
 * Coordinates are a 1440 x 320 field; the hero scales it to cover its box, so a phone sees the
 * middle of the same band at a readable size, not a squeezed copy.
 */

/** The field the band is drawn in. */
export const FIELD = { width: 1440, height: 320 } as const;

/** One slow wave: amplitude, cycles across the field, phase, and its period in seconds. */
export type Wave = readonly [
  amp: number,
  cycles: number,
  phase: number,
  period: number,
];

/**
 * Every period is longer than 8 s (most are 20 to 60 s), so nothing in the hero moves faster than
 * a slow breath. Each wave travels to the left, like a live chart.
 */
export const BAND = {
  /** The middle of the band, as a share of the field's height. */
  centre: 0.5,
  centreWaves: [
    [0.085, 0.55, 0.9, 47],
    [0.04, 1.35, 2.1, 31],
    [0.016, 2.6, 4.0, 23],
  ] as Wave[],
  /** Half the band's height. */
  half: 0.15,
  halfWaves: [
    [0.035, 0.8, 0.4, 53],
    [0.015, 2.1, 1.0, 37],
  ] as Wave[],
  /**
   * The line, as a share of the half-height around the middle. The amplitudes add up to 0.66, so
   * the line can never leave the band: this is the calm day the mark stands for.
   */
  lineWaves: [
    [0.36, 1.7, 0.3, 29],
    [0.18, 4.3, 1.7, 19],
    [0.08, 9.0, 0.6, 13],
    [0.04, 17.0, 2.2, 11],
  ] as Wave[],
  /**
   * The threads the band is woven from: the same measurement on the seven days before, as faint
   * lines. Each is the line's waves shifted in phase and scaled; the largest scale keeps the
   * sum under 0.9, so every thread stays inside the band too.
   */
  threads: Array.from({ length: 7 }, (_, k) => ({
    shift: Math.round((0.8 + k * 2.39996) * 1000) / 1000,
    scale: Math.round((0.9 + 0.42 * ((k * 0.618034) % 1)) * 1000) / 1000,
  })),
  /** How the ribbon turns along its length, which is where the light catches it. */
  twistWaves: [
    [0.9, 0.35, 0.7, 61],
    [0.35, 1.1, 2.0, 41],
  ] as Wave[],
  /** The moment both drawings start from, in seconds. */
  start: 7,
};

const TAU = Math.PI * 2;

function sum(waves: readonly Wave[], u: number, t: number): number {
  let total = 0;
  for (const [amp, cycles, phase, period] of waves) {
    total += amp * Math.sin(TAU * (cycles * u + t / period) + phase);
  }
  return total;
}

/** The line's waves for one of the seven earlier days. */
export function threadWaves(k: number): Wave[] {
  const { shift, scale } = BAND.threads[k];
  return BAND.lineWaves.map(
    ([amp, cycles, phase, period], i) =>
      [amp * scale, cycles, phase + shift * (i + 1), period] as const,
  );
}

/** The band and the line at one point (u from 0 to 1 across the field), in field units. */
export function bandAt(u: number, t = BAND.start) {
  const h = FIELD.height;
  const centre = (BAND.centre + sum(BAND.centreWaves, u, t)) * h;
  const half = (BAND.half + sum(BAND.halfWaves, u, t)) * h;
  const line = centre + half * sum(BAND.lineWaves, u, t);
  const threads = BAND.threads.map(
    (_, k) => centre + half * sum(threadWaves(k), u, t),
  );
  const twist = sum(BAND.twistWaves, u, t);
  return { centre, half, line, threads, twist };
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * The static drawing: the band's outline, its top edge, the line, and where the light catches the
 * ribbon along its length (gradient stops), all at the start moment.
 */
export function bandSvg(samples = 240) {
  const points = Array.from({ length: samples + 1 }, (_, i) => {
    const u = i / samples;
    return { x: u * FIELD.width, u, ...bandAt(u) };
  });
  const top = points.map((p) => `${round(p.x)},${round(p.centre - p.half)}`);
  const bottom = points
    .map((p) => `${round(p.x)},${round(p.centre + p.half)}`)
    .reverse();
  const band = `M${top.join("L")}L${bottom.join("L")}Z`;
  const edge = `M${top.join("L")}`;
  const line = `M${points.map((p) => `${round(p.x)},${round(p.line)}`).join("L")}`;
  const threads = BAND.threads.map(
    (_, k) =>
      `M${points.map((p) => `${round(p.x)},${round(p.threads[k])}`).join("L")}`,
  );
  // The same light as the shader, read along the ribbon a little above its middle.
  const sheen = points
    .filter((_, i) => i % 8 === 0)
    .map((p) => ({
      offset: round(p.u * 100),
      light: Math.round(lightAt(p.twist, -0.2) * 1000) / 1000,
      glint: Math.round(glintAt(p.twist, -0.3) * 1000) / 1000,
    }));
  return { band, edge, line, threads, sheen };
}

/** Where the light comes from: above, a little to the left, toward the viewer (y points down). */
export const LIGHT = (() => {
  const [x, y, z] = [-0.25, -0.6, 0.76];
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len] as const;
})();

/**
 * How much light one point of the ribbon catches, 0 to 1: the ribbon turns along its length
 * (twist) and bends a little across its height (v, -1 at the top edge, 1 at the bottom).
 * src/scripts/ribbon.ts does the same in the shader.
 */
export function lightAt(twist: number, v: number): number {
  const ny = Math.sin(twist) + v * 0.35;
  const nz = Math.cos(twist);
  const len = Math.hypot(ny, nz) || 1;
  return Math.max(0, (ny * LIGHT[1] + nz * LIGHT[2]) / len);
}

/** The glint: a narrow highlight where the ribbon faces halfway between the light and the viewer. */
export function glintAt(twist: number, v: number): number {
  const ny = Math.sin(twist) + v * 0.35;
  const nz = Math.cos(twist);
  const len = Math.hypot(ny, nz) || 1;
  const [hy, hz] = [LIGHT[1], LIGHT[2] + 1];
  const hl = Math.hypot(LIGHT[0], hy, hz);
  const d = Math.max(0, ((ny / len) * hy + (nz / len) * hz) / hl);
  return d ** GLINT_POWER;
}

/** How narrow the glint is. */
export const GLINT_POWER = 26;
