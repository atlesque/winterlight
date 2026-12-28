// A song's name and its file names on the Falcon Player, from the name of the file it came in.
const NOISE =
  /[([{][^)\]}]*\b(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|hd|hq|4k|explicit|topic|clip|mv)\b[^)\]}]*[)\]}]/gi;
// Downloaders add the video's id: eleven characters with capitals or digits in the middle.
const ID = /\s*(?:[[(](?=[\w-]+[A-Z0-9_-])[\w-]{11}[\])]|[-\s](?=[\w-]*\d)(?=[\w-]*[A-Z])[\w-]{11})\s*$/;
export function titleOf(fileName) {
  const base = fileName.replace(/\.[a-z0-9]{2,4}$/i, ''),
    title = base
      .replace(ID, '')
      .replace(/_/g, ' ')
      .replace(NOISE, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s-]+|[\s-]+$/g, '');
  return title || base;
}

// Letters, digits, spaces and dashes only: these names end up in web addresses and in playlists.
export const PREFIX = 'Song - ';
export function safeName(title) {
  const plain = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^A-Za-z0-9 -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .trim();
  return PREFIX + (plain || 'untitled');
}
