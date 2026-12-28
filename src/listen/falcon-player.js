// The Falcon Player's own web API (http://fpp.local/api/openapi.json, version 10.5), for the page when the Pi serves
// it: put a song and its sequence there, and let them play after what is playing now.
const CHUNK = 4 * 1024 * 1024, // music goes over in pieces, as in the Falcon Player's own file manager
  IDLE = 0; // fppd's status when nothing plays

// Many answers are { status: 'OK' } or { Status: 'Error', Message }, some with code 200, and some are just words.
function read(path, code, text) {
  let answer = text;
  try {
    answer = JSON.parse(text);
  } catch {
    // Words.
  }
  const status = answer?.Status ?? answer?.status,
    fine = code >= 200 && code < 300;
  if (!fine || (typeof status === 'string' && !/^ok$/i.test(status)))
    throw new Error(answer?.Message || answer?.message || `${path} gave ${fine ? status : code}`);
  return answer;
}
async function ask(root, path, options) {
  const response = await fetch(root + path, options);
  return read(path, response.status, await response.text());
}
const post = (root, path, body) =>
  ask(root, path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
// told(bytes) hears how much has gone, which fetch can't say.
const send = (root, path, blob, told) =>
  new Promise((done, fail) => {
    const request = new XMLHttpRequest();
    request.open('POST', root + path);
    request.setRequestHeader('Content-Type', 'text/plain');
    request.upload.onprogress = e => told(e.loaded);
    request.onerror = () => fail(new Error('the connection to the Pi broke'));
    request.onload = () => {
      try {
        done(read(path, request.status, request.responseText));
      } catch (error) {
        fail(error);
      }
    };
    request.send(blob);
  });

// A playlist of one song: its sequence with its sound.
export const songPlaylist = (name, { sequence, media, seconds }) => ({
  name,
  version: 3,
  repeat: 0,
  loopCount: 0,
  empty: false,
  desc: '',
  random: 0,
  leadIn: [],
  mainPlaylist: [
    {
      type: 'both',
      enabled: 1,
      playOnce: 0,
      sequenceName: sequence,
      mediaName: media,
      videoOut: '--Default--',
      timecode: 'Default',
      duration: seconds,
    },
  ],
  leadOut: [],
  playlistInfo: { total_duration: seconds, total_items: 1 },
});

// The Falcon Player at this address, or null where there is none.
export async function connect(root = '/api') {
  try {
    const status = await ask(root, '/system/status', { signal: AbortSignal.timeout(5000) });
    if (typeof status !== 'object' || !('fppd' in status)) return null;
  } catch {
    return null;
  }
  return {
    // The playlists made here, by name.
    songs: async prefix =>
      (await ask(root, '/playlists')).filter(n => n.startsWith(prefix)).sort((a, b) => a.localeCompare(b)),
    // told(bytes) hears how much has gone over. A sequence that is playing goes on with its old file.
    saveSequence: (name, blob, told = () => {}) => send(root, `/sequence/${encodeURIComponent(name)}`, blob, told),
    async saveMusic(name, blob, told = () => {}) {
      for (let at = 0; at < blob.size; at += CHUNK) {
        const part = blob.slice(at, at + CHUNK);
        await ask(root, '/file/music', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/offset+octet-stream',
            'Upload-Offset': String(at),
            'Upload-Length': String(blob.size),
            'Upload-Name': name,
          },
          body: part,
        });
        told(at + part.size);
      }
    },
    savePlaylist: (name, song) => post(root, `/playlist/${encodeURIComponent(name)}`, songPlaylist(name, song)),
    // After the item that is playing now; right away if nothing plays.
    async playNext(name) {
      const idle = (await ask(root, '/system/status')).status === IDLE;
      await post(
        root,
        '/command',
        idle
          ? { command: 'Start Playlist', args: [name, 'false', 'false'] }
          : { command: 'Insert Playlist After Current', args: [name, '-1', '-1', 'false'] },
      );
    },
  };
}
