import { STYLES, SPEEDS, makeSequence } from './index.js';

// What the blind test (app/pages/blindtest.vue) compares now, and on which song.
// A new round needs a new id, so ratings of an earlier one are not taken for it.
//
// Round 1 (December 2026) compared three analyses with three mappings. The favourite was
// "Beat grid + Band members"; round 2 is about how fast and in which colours it is lit.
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
  id: 'california-lullabye-2',
  name: 'round 2',
  song: SONG,
  analyses: ['grid'],
  rows: { name: 'style', items: STYLES },
  columns: { name: 'speed', items: SPEEDS },
  extras: [
    {
      id: 'round-1',
      name: 'Round 1 favourite',
      about: 'Beat grid + Band members as it was, for comparison.',
      make: data => makeSequence(data.grid, 'cast'),
    },
  ],
  make: (data, row, column) => makeSequence(data.grid, `${row.id}-${column.id}`),
};
