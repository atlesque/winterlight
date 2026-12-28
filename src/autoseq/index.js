import { readAnalysis } from './analysis.js';
import { ownHouse } from './rig.js';
import { cast } from './cast.js';
import { canvas } from './canvas.js';
import { direct } from './director.js';
import { stage, LETTERS, BEATS } from './stage.js';
import { concert } from './concert.js';

// Light sequences from any song, in two steps (docs/auto-sequences.md). Step 1,
// tools/autoseq/ or src/listen/, describes the audio once, in one of three ways.
// Step 2, here, plays such an analysis on a set of props.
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

// The later generations: the band members again, slower and lit like a live show (stage.js).
export { LETTERS, BEATS };
export const STAGES = [
  ...LETTERS.flatMap(l =>
    BEATS.map(b => ({ id: `${l.id}-${b.id}`, name: `${l.name}, ${b.name.toLowerCase()}`, map: stage(l, b) })),
  ),
  { id: 'build', name: 'One colour to all colours', map: stage() },
];

// What the song page uses: for whole songs, with more dark (concert.js).
export const CONCERT = { id: 'concert', name: 'Concert', map: concert };

let house = null;
// data is an analysis file's content. Returns { seconds, pixels(t, rgb) }, as src/sequences/ has them.
export function makeSequence(data, mapping, rig = (house ??= ownHouse())) {
  const chosen = [...MAPPINGS, ...STAGES, CONCERT].find(m => m.id === mapping);
  if (!chosen) throw new Error(`No mapping ${mapping}`);
  return chosen.map(readAnalysis(data), rig);
}
