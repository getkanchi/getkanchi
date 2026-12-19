/**
 * Kanchi's mark: a cube whose top face is an eye. One path, filled with the text colour, drawn
 * on a 100 × 100 grid. The outline is a regular hexagon with smooth corners (rounder at the top
 * and bottom than at the sides); the eye is the cube's top face with curved lids, and the pupil
 * sits in its middle. public/favicon.svg and the mascot (src/lib/mascot.ts) use the same paths.
 */
export const MARK = {
  hex: "M30.08 11.5C49.4 0.35 50.6 0.35 69.92 11.5L78.32 16.35C92.85 24.74 93.3 25.52 93.3 42.3L93.3 57.7C93.3 74.48 92.85 75.26 78.32 83.65L69.92 88.5C50.6 99.66 49.4 99.66 30.08 88.5L21.68 83.65C7.15 75.26 6.7 74.48 6.7 57.7L6.7 42.3C6.7 25.52 7.15 24.74 21.68 16.35Z",
  lens: "M16.7 30.77L25.02 25.39C47.5 10.85 52.5 10.85 74.98 25.39L83.3 30.77L74.98 36.16C52.5 50.69 47.5 50.69 25.02 36.16Z",
  eye: { cx: 50, cy: 30.77, r: 9.5 },
  /** The outline's own box, for setting the mark beside text without empty space around it. */
  box: { x: 6.7, y: 3.14, width: 86.6, height: 93.72 },
} as const;

const { cx, cy, r } = MARK.eye;

/** The whole mark as one even-odd path: the cube, the eye cut out of it, the pupil inside. */
export const MARK_PATH = `${MARK.hex}${MARK.lens}M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
