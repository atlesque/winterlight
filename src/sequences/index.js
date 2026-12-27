import { IDLE } from './idle.js';
import { WINTER } from './winter.js';
import { SHOW_SECONDS } from '../software/plan.js';

// The sequences the sequences page lists, in playlist order. A generated one
// has pixels(t, rgb), which fills one colour per pixel of our house
// (src/sequences/field.js BULBS) for time t; the same function feeds the 3D
// page and tools/fseq/sequence.mjs, which writes the Falcon Player file. The main show instead plays the detected cue file with
// its soundtrack, as on the light show page.
export const SEQUENCES = [
  IDLE,
  WINTER,
  {
    id: 'show',
    name: 'Wizards in Winter',
    seconds: SHOW_SECONDS,
    loop: false,
    show: true,
    summary: 'The main show with its music, on request',
    about:
      'The full show, from the cue file detected on the original video, with its soundtrack. Falcon Player plays it as show.fseq with show.mp3.',
  },
];
export const sequenceById = id => SEQUENCES.find(s => s.id === id);
