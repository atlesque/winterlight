// The blind test's state and scoring, without any page around it. A round (round.js)
// says what is compared: every row combined with every column, plus extras. The
// sequences are shuffled once per test and only known by their number until a
// favourite is picked.

export const STARS = 5;

// Everything a round plays: { id, name, about: [lines], make(data) }.
export function entriesOf(round) {
  const { rows, columns, extras = [] } = round;
  return [
    ...rows.items.flatMap(row =>
      columns.items.map(column => ({
        id: `${row.id}/${column.id}`,
        name: `${row.name} + ${column.name}`,
        about: [row.about, column.about],
        make: data => round.make(data, row, column),
      })),
    ),
    ...extras.map(x => ({ ...x, about: [x.about] })),
  ];
}
export const entryOf = (round, id) => entriesOf(round).find(e => e.id === id);

// stage: 'start', then 'rate' (one by one), 'pick' (the favourite), 'result'.
export function newTest(round, random = Math.random) {
  const order = entriesOf(round).map(e => e.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { round: round.id, stage: 'start', order, stars: order.map(() => 0), at: 0, favourite: null };
}

// A saved test is only taken up again when it is for this round and still makes sense.
export function restoreTest(text, round) {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return null;
  }
  const ids = entriesOf(round).map(e => e.id),
    n = ids.length;
  const whole = (v, top) => Number.isInteger(v) && v >= 0 && v <= top;
  if (saved?.round !== round.id || !['start', 'rate', 'pick', 'result'].includes(saved.stage)) return null;
  if (!Array.isArray(saved.order) || [...saved.order].sort().join() !== [...ids].sort().join()) return null;
  if (!Array.isArray(saved.stars) || saved.stars.length !== n || !saved.stars.every(s => whole(s, STARS))) return null;
  if (!whole(saved.at, n - 1) || !(saved.favourite === null || whole(saved.favourite, n - 1))) return null;
  if (saved.stage === 'result' && saved.favourite === null) return null;
  if (['pick', 'result'].includes(saved.stage) && !allRated(saved)) return null;
  const { stage, order, stars, at, favourite } = saved;
  return { round: round.id, stage, order, stars, at, favourite };
}

export const allRated = test => test.stars.every(Boolean);
// The first sequence without stars, looking on from the current one; -1 when all have them.
export function nextUnrated(test) {
  const n = test.stars.length;
  for (let k = 1; k <= n; k++) if (!test.stars[(test.at + k) % n]) return (test.at + k) % n;
  return -1;
}

// Places (from 0) from most to fewest stars; ties keep the order they were played in.
export const byStars = test =>
  test.order.map((_, place) => place).sort((a, b) => test.stars[b] - test.stars[a] || a - b);

const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
export function results(test, round) {
  const { rows, columns, extras = [] } = round;
  const cell = id => {
    const place = test.order.indexOf(id);
    return { ...entryOf(round, id), place, stars: test.stars[place], favourite: place === test.favourite };
  };
  const ranking = byStars(test);
  // The favourite leads its own star group.
  if (test.favourite !== null)
    ranking.sort((a, b) => test.stars[b] - test.stars[a] || (b === test.favourite) - (a === test.favourite) || a - b);
  const line = (item, cells) => ({
    id: item.id,
    name: item.name,
    about: item.about,
    cells,
    average: mean(cells.map(c => c.stars)),
  });
  return {
    favourite: test.favourite === null ? null : cell(test.order[test.favourite]),
    ranking: ranking.map(k => cell(test.order[k])),
    rows: rows.items.map(row =>
      line(
        row,
        columns.items.map(column => cell(`${row.id}/${column.id}`)),
      ),
    ),
    columns: columns.items.map(column =>
      line(
        column,
        rows.items.map(row => cell(`${row.id}/${column.id}`)),
      ),
    ),
    extras: extras.map(x => cell(x.id)),
  };
}

// The result as plain text, to copy or save.
export function resultText(test, round, date) {
  const r = results(test, round),
    average = l => `  ${l.name}: ${l.average.toFixed(1)}`;
  return [
    `Winterlight blind test, ${round.name}${date ? `, ${date}` : ''}`,
    `Song: ${round.song.title}, ${round.song.artist}`,
    '',
    `Favourite: ${r.favourite.name} (sequence ${r.favourite.place + 1}, ${r.favourite.stars} of ${STARS} stars)`,
    '',
    `Ratings (${round.rows.name} + ${round.columns.name})`,
    ...r.ranking.map(
      x =>
        `  ${'★'.repeat(x.stars)}${'☆'.repeat(STARS - x.stars)}  ${x.name} (sequence ${x.place + 1})${x.favourite ? ', favourite' : ''}`,
    ),
    '',
    `Average stars per ${round.rows.name}`,
    ...r.rows.map(average),
    '',
    `Average stars per ${round.columns.name}`,
    ...r.columns.map(average),
    '',
  ].join('\n');
}
