import { ANALYSES, MAPPINGS } from './index.js';

// The blind test's state and scoring, without any page around it. Every
// analysis is paired with every mapping; the nine sequences are shuffled once
// per test and only known by their number until a favourite is picked.

export const STARS = 5;
export const COMBOS = ANALYSES.flatMap(a => MAPPINGS.map(m => `${a.id}/${m.id}`));
export const comboOf = id => {
  const [analysis, mapping] = id.split('/');
  return { analysis: ANALYSES.find(a => a.id === analysis), mapping: MAPPINGS.find(m => m.id === mapping) };
};
export const comboName = id => `${comboOf(id).analysis.name} + ${comboOf(id).mapping.name}`;

// stage: 'start', then 'rate' (one by one), 'pick' (the favourite), 'result'.
export function newTest(song, random = Math.random) {
  const order = [...COMBOS];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { song, stage: 'start', order, stars: order.map(() => 0), at: 0, favourite: null };
}

// A saved test is only taken up again when it is for this song and still makes sense.
export function restoreTest(text, song) {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return null;
  }
  const n = COMBOS.length;
  const whole = (v, top) => Number.isInteger(v) && v >= 0 && v <= top;
  if (saved?.song !== song || !['start', 'rate', 'pick', 'result'].includes(saved.stage)) return null;
  if (!Array.isArray(saved.order) || [...saved.order].sort().join() !== [...COMBOS].sort().join()) return null;
  if (!Array.isArray(saved.stars) || saved.stars.length !== n || !saved.stars.every(s => whole(s, STARS))) return null;
  if (!whole(saved.at, n - 1) || !(saved.favourite === null || whole(saved.favourite, n - 1))) return null;
  if (saved.stage === 'result' && saved.favourite === null) return null;
  if (['pick', 'result'].includes(saved.stage) && !allRated(saved)) return null;
  const { stage, order, stars, at, favourite } = saved;
  return { song, stage, order, stars, at, favourite };
}

export const allRated = test => test.stars.every(Boolean);
// The first sequence without stars, looking on from the current one; -1 when all have them.
export function nextUnrated(test) {
  const n = test.stars.length;
  for (let k = 1; k <= n; k++) if (!test.stars[(test.at + k) % n]) return (test.at + k) % n;
  return -1;
}

// Places (0 to 8) from most to fewest stars; ties keep the order they were played in.
export const byStars = test =>
  test.order.map((_, place) => place).sort((a, b) => test.stars[b] - test.stars[a] || a - b);

const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
export function results(test) {
  const place = id => test.order.indexOf(id);
  const starsOf = id => test.stars[place(id)];
  const ranking = byStars(test);
  if (test.favourite !== null) {
    // The favourite leads its own star group.
    ranking.sort((a, b) => test.stars[b] - test.stars[a] || (b === test.favourite) - (a === test.favourite) || a - b);
  }
  return {
    favourite: test.favourite === null ? null : test.order[test.favourite],
    ranking: ranking.map(k => ({ place: k, id: test.order[k], stars: test.stars[k], favourite: k === test.favourite })),
    table: ANALYSES.map(a => ({
      ...a,
      average: mean(MAPPINGS.map(m => starsOf(`${a.id}/${m.id}`))),
      cells: MAPPINGS.map(m => {
        const id = `${a.id}/${m.id}`;
        return { id, place: place(id), stars: starsOf(id), favourite: place(id) === test.favourite };
      }),
    })),
    mappings: MAPPINGS.map(m => ({ ...m, average: mean(ANALYSES.map(a => starsOf(`${a.id}/${m.id}`))) })),
  };
}

// The result as plain text, to copy or save.
export function resultText(test, songName, date) {
  const r = results(test);
  const line = (name, average) => `  ${name}: ${average.toFixed(1)}`;
  return [
    `Winterlight blind test${date ? `, ${date}` : ''}`,
    `Song: ${songName}`,
    '',
    `Favourite: ${comboName(r.favourite)} (sequence ${test.favourite + 1}, ${test.stars[test.favourite]} of ${STARS} stars)`,
    '',
    'Ratings (analysis + mapping)',
    ...r.ranking.map(
      x =>
        `  ${'★'.repeat(x.stars)}${'☆'.repeat(STARS - x.stars)}  ${comboName(x.id)} (sequence ${x.place + 1})${x.favourite ? ', favourite' : ''}`,
    ),
    '',
    'Average stars per analysis',
    ...r.table.map(a => line(a.name, a.average)),
    '',
    'Average stars per mapping',
    ...r.mappings.map(m => line(m.name, m.average)),
    '',
  ].join('\n');
}
