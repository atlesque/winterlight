import { TOTAL_CHANNELS } from '../software/plan.js';

// The Falcon Player's own web API (http://fpp.local/api/openapi.json, version 10.5), for the page when the Pi serves
// it: put a song and its sequence there, and let them play after what is playing now.
const CHUNK = 4 * 1024 * 1024, // music goes over in pieces, as in the Falcon Player's own file manager
  IDLE = 0, // fppd's status when nothing plays
  PLAYING = 1;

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
async function file(root, path) {
  const response = await fetch(root + path);
  if (!response.ok) throw new Error(`${path} gave ${response.status}`);
  return response.blob();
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

// A playlist of the Falcon Player.
const playlist = (name, items, seconds, desc = '') => ({
  name,
  version: 3,
  repeat: 0,
  loopCount: 0,
  empty: false,
  desc,
  random: 0,
  leadIn: [],
  mainPlaylist: items,
  leadOut: [],
  playlistInfo: { total_duration: seconds, total_items: items.length },
});
// A song: its sequence with its sound.
const songItem = ({ sequence, media, seconds }) => ({
  type: 'both',
  enabled: 1,
  playOnce: 0,
  sequenceName: sequence,
  mediaName: media,
  videoOut: '--Default--',
  timecode: 'Default',
  duration: seconds,
});

// The songs that wait. The Falcon Player remembers one playlist to play after the current item, and a second one
// replaces it. It reads a playlist's file when the playlist starts; changes after that do nothing. So every waiting song
// is a playlist of its own, "Winterlight queue 1", 2, …, and each ends with the command that puts the next one after
// it. A new song goes behind the last one, as that command in its file. If the last one is already playing, the file only
// serves as a note and the command goes directly to the Falcon Player too. All of it is on the Pi, so the songs play in
// order with this page closed.
const QUEUE = 'Winterlight queue ',
  INSERT = 'Insert Playlist After Current',
  after = name => ({ command: INSERT, args: [name, '-1', '-1', 'false'] }),
  followedBy = name => ({ type: 'command', enabled: 1, playOnce: 0, ...after(name) }),
  LATE = 10, // seconds a song may start later than expected
  SOON = 3; // this close to the end of an item it may already be too late to change what comes next
const placeOf = name => (name?.startsWith(QUEUE) ? +name.slice(QUEUE.length) : 0),
  isSong = item => item.type === 'both',
  titleIn = list => list.mainPlaylist.find(isSong)?.sequenceName.replace(/\.fseq$/, ''),
  // The first song's playlist notes when it should start, as nothing else tells that it waits.
  startOf = list => +(/starts (\d+)/.exec(list?.desc ?? '')?.[1] ?? 0);

// The Falcon Player at this address, or null where there is none.
export async function connect(root = '/api') {
  const status = () => ask(root, '/fppd/status', { signal: AbortSignal.timeout(5000) }),
    save = list => post(root, `/playlist/${encodeURIComponent(list.name)}`, list),
    load = name => ask(root, `/playlist/${encodeURIComponent(name)}`),
    command = body => post(root, '/command', body);
  try {
    if (!('fppd' in (await status()))) return null;
  } catch {
    return null;
  }

  // What waits: { now, lists, running }, with the playlists from the one that plays or comes first up to the last.
  async function waiting() {
    const now = await status(),
      place = now.status === IDLE ? 0 : placeOf(now.current_playlist?.playlist),
      names = now.status === IDLE ? [] : await ask(root, '/playlists'),
      lists = [];
    for (let next = place || 1; names.includes(QUEUE + next);) {
      const list = await load(QUEUE + next);
      if (!list.mainPlaylist?.some(isSong)) break;
      // Without one that plays, the first one waits, or it is from before.
      if (!place && !lists.length && Date.now() / 1000 > startOf(list) + LATE) break;
      lists.push(list);
      const link = list.mainPlaylist.find(i => i.type === 'command' && i.command === INSERT);
      // Only onwards, so a damaged file can't send this round in circles.
      next = placeOf(link?.args?.[0]) === next + 1 ? next + 1 : 0;
    }
    return { now, lists, running: place > 0 };
  }

  let turn = Promise.resolve();
  // One at a time: two songs that look for the end of the queue together would take the same place.
  const inTurn = work => (turn = turn.catch(() => {}).then(work));

  return {
    // The songs made here, by name.
    songs: async prefix =>
      (await ask(root, '/playlists')).filter(n => n.startsWith(prefix)).sort((a, b) => a.localeCompare(b)),
    // The other sequences that are for all our lights, by name.
    async sequences(prefix) {
      const names = (await ask(root, '/sequence'))
          .map(n => n.replace(/\.fseq$/, ''))
          .filter(n => !n.startsWith(prefix)),
        about = await Promise.all(
          names.map(n => ask(root, `/sequence/${encodeURIComponent(`${n}.fseq`)}/meta`).catch(() => null)),
        );
      return names.filter((_, i) => about[i]?.ChannelCount === TOTAL_CHANNELS).sort((a, b) => a.localeCompare(b));
    },
    readSequence: name => file(root, `/sequence/${encodeURIComponent(`${name}.fseq`)}`),
    readMusic: name => file(root, `/file/music/${encodeURIComponent(name)}`),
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
    saveSong: (name, song) => save(playlist(name, [songItem(song)], song.seconds)),

    // The song that plays now and the ones after it, by name.
    async queue() {
      const { lists, running } = await waiting(),
        names = lists.map(titleIn);
      return { playing: running ? (names.shift() ?? '') : '', next: names };
    },
    // Puts a song at the end of the queue, which starts after the item that is playing now, or right away if nothing
    // plays. Gives how many songs come before it.
    enqueue: name =>
      inTurn(async () => {
        const known = (await ask(root, '/playlists')).includes(name),
          song = known && (await load(name)).mainPlaylist?.find(isSong);
        if (!song) throw new Error('the song is no longer on the Pi');
        let state = await waiting();
        for (let tries = 0; tries < 8 && state.now.status === PLAYING; tries++) {
          if (+state.now.seconds_remaining > SOON) break;
          await new Promise(done => setTimeout(done, 1000));
          state = await waiting();
        }
        const { now, lists, running } = state,
          last = lists.at(-1);
        if (now.status !== IDLE && now.status !== PLAYING) throw new Error(`it is ${now.status_name}`);
        const mine = (place, desc) => playlist(QUEUE + place, [song], song.duration, desc);
        if (!last) {
          const starts = Math.round(Date.now() / 1000 + (+now.seconds_remaining || 0));
          await save(mine(1, `starts ${starts}`));
          if (now.status === PLAYING) await command(after(QUEUE + 1));
          else {
            await command({ command: 'Start Playlist', args: [QUEUE + 1, 'false', 'false'] });
            // Until it says that it plays, the next song would think that nothing does.
            for (let tries = 0; tries < 20 && (await status()).status === IDLE; tries++)
              await new Promise(done => setTimeout(done, 200));
          }
          return 0;
        }
        const list = mine(placeOf(last.name) + 1);
        await save(list);
        await save({ ...last, mainPlaylist: [...last.mainPlaylist, followedBy(list.name)] });
        if (!running) {
          // Asking again for the first one changes nothing, unless the Falcon Player has forgotten it.
          await command(after(lists[0].name));
        } else if (lists.length === 1) await command(after(list.name));
        return lists.length;
      }),
  };
}
