// The plan of a sequence: which part, colours and moves every player has when. The mapping "concert" gives it
// (sequence.plan()), the song page shows it as a timeline, and a Falcon Player file carries it along as a line of text.
//   { seconds, parts: [{ from, to, label, level, colors }], players: [{ name, plays, spans: [{ from, to, colors, move }] }] }
// Colours are lists of [r, g, b] from 0 to 1. A span is a time in which nothing about the player changes.
const VERSION = 1,
  STEP = 0.25, // seconds
  // The header of the file has room for 64 kB, with the index of its blocks.
  LONGEST = 40000;
const hex = color =>
    color
      .map(v =>
        Math.round(255 * v)
          .toString(16)
          .padStart(2, '0'),
      )
      .join(''),
  color = text => [0, 2, 4].map(k => parseInt(text.slice(k, k + 2), 16) / 255);

// As short text, or '' for a plan that would be too long. It has no double quotes, so a program that prints the headers
// of a file as JSON can't trip over it.
export function packPlan({ seconds, parts, players }) {
  const colors = [],
    moves = [],
    at = (list, value) => (list.includes(value) ? list.indexOf(value) : list.push(value) - 1),
    colorsAt = list => at(colors, list.map(hex).join(' '));
  const text = JSON.stringify({
    v: VERSION,
    seconds,
    parts: parts.map(p => [p.from, p.to, p.label, p.level, colorsAt(p.colors)]),
    players: players.map(({ name, plays, spans }) => [
      name,
      plays,
      spans.flatMap(s => [Math.round(s.from / STEP), Math.round(s.to / STEP), colorsAt(s.colors), at(moves, s.move)]),
    ]),
    colors,
    moves,
  })
    .replaceAll("'", '`')
    .replaceAll('"', "'");
  return text.length > LONGEST ? '' : text;
}

// The plan back from that text, or null when there is none that this version can read.
export function readPlan(text) {
  if (!text) return null;
  try {
    const { v, seconds, parts, players, colors, moves } = JSON.parse(text.replaceAll("'", '"'));
    if (v !== VERSION) return null;
    const lists = colors.map(c => c.split(' ').map(color));
    return {
      seconds,
      parts: parts.map(([from, to, label, level, c]) => ({ from, to, label, level, colors: lists[c] })),
      players: players.map(([name, plays, numbers]) => ({
        name,
        plays,
        spans: Array.from({ length: numbers.length / 4 }, (_, k) => {
          const [from, to, c, move] = numbers.slice(4 * k, 4 * k + 4);
          return { from: from * STEP, to: Math.min(seconds, to * STEP), colors: lists[c], move: moves[move] };
        }),
      })),
    };
  } catch {
    return null;
  }
}
