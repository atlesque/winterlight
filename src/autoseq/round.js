import { LETTERS, BEATS, makeSequence } from './index.js';

// What the blind test (app/pages/blindtest.vue) compares now, and on which song.
// A new round needs a new id, so ratings of an earlier one are not taken for it.
//
// Round 1 (December 2026) compared three analyses with three mappings, round 2 three ways to
// colour the winner at two speeds. Round 3 is about the letters and the beat. The results are
// in docs/auto-sequences.md.
export const SONG = {
  // 30 seconds with a quiet verse, a stop and the full band. The analyses are in outputs/autoseq/<id>/.
  id: 'california-lullabye',
  title: 'California Lullabye',
  artist: 'Josh Woodward',
  url: 'https://www.joshwoodward.com/',
  licence: 'CC BY 3.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
  audio: '/media/california-lullabye-30s.mp3',
  seconds: 30,
};

// Every row is combined with every column; extras stand beside the table.
export const ROUND = {
  id: 'california-lullabye-3',
  name: 'round 3',
  song: SONG,
  analyses: ['grid'],
  rows: { name: 'letter change', items: LETTERS },
  columns: { name: 'beat strength', items: BEATS },
  extras: [
    {
      id: 'round-2',
      name: 'Round 2 favourite',
      about: 'One colour to all colours, every other beat, as it was, for comparison.',
      make: data => makeSequence(data.grid, 'build'),
    },
  ],
  make: (data, row, column) => makeSequence(data.grid, `${row.id}-${column.id}`),
};
