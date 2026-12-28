import { readAnalysis } from './analysis.js';
import { ownHouse } from './rig.js';
import { cast } from './cast.js';
import { canvas } from './canvas.js';
import { direct } from './director.js';
import { stage, STYLES, SPEEDS } from './stage.js';

// Light sequences from any song, in two steps (docs/auto-sequences.md). Step 1,
// tools/autoseq/analyze.py, describes the audio once, in one of three ways.
// Step 2, here, plays such an analysis on a set of props, in one of three ways.
export const ANALYSES = [
  {
    id: 'bands',
    name: 'Frequency bands',
    about: 'Follows how loud seven bands from sub bass to treble are, moment by moment.',
  },
  { id: 'grid', name: 'Beat grid', about: 'Finds beats, bars, chords and repeats, and reads everything on that grid.' },
  { id: 'instruments', name: 'Instruments', about: 'Separates the instruments and writes down what each one plays.' },
];
export const MAPPINGS = [
  { id: 'cast', name: 'Band members', about: 'Every part of the music has its own props.', map: cast },
  { id: 'canvas', name: 'One picture', about: 'Shapes and colours move across the whole house.', map: canvas },
  { id: 'director', name: 'Choreography', about: 'Looks and steps planned per section and bar.', map: direct },
];

// The second generation: the band members again, slower and lit like a live show (stage.js).
export { STYLES, SPEEDS };
export const STAGES = STYLES.flatMap(style =>
  SPEEDS.map(speed => ({
    id: `${style.id}-${speed.id}`,
    name: `${style.name}, ${speed.name.toLowerCase()}`,
    about: `${style.about} ${speed.about}`,
    map: stage(style, speed),
  })),
);

let house = null;
// data is an analysis file's content. Returns { seconds, pixels(t, rgb) }, as src/sequences/ has them.
export function makeSequence(data, mapping, rig = (house ??= ownHouse())) {
  const chosen = [...MAPPINGS, ...STAGES].find(m => m.id === mapping);
  if (!chosen) throw new Error(`No mapping ${mapping}`);
  return chosen.map(readAnalysis(data), rig);
}
