// Plays the sound the page has already decoded. An <audio> element can't: the Falcon Player's web server only lets
// pages play media from its own address, not a file someone just dropped in.
export const silence = seconds => new AudioBuffer({ length: Math.ceil(seconds * 8000), sampleRate: 8000 });

export function soundPlayer({ changed = () => {} } = {}) {
  let context = null,
    volume = null,
    sound = null,
    node = null,
    begun = 0, // the context's time at which the song's start would have been
    at = 0, // seconds into the song, while it is paused
    level = 1;
  const time = () => (node ? Math.min(context.currentTime - begun, sound.duration) : at);

  function halt() {
    if (!node) return;
    at = Math.max(0, time());
    node.onended = null;
    node.stop();
    node = null;
  }
  function begin() {
    if (at >= sound.duration) at = 0;
    node = new AudioBufferSourceNode(context, { buffer: sound });
    node.connect(volume);
    node.onended = () => {
      halt();
      changed(false);
    };
    begun = context.currentTime - at;
    node.start(0, at);
  }
  return {
    get time() {
      return time();
    },
    set time(t) {
      if (!sound) return;
      const playing = !!node;
      halt();
      at = Math.max(0, Math.min(t, sound.duration));
      if (playing) begin();
    },
    get playing() {
      return !!node;
    },
    load(buffer) {
      halt();
      sound = buffer;
      at = 0;
      changed(false);
    },
    // Call it in a tap or a key press, before anything that takes time: browsers don't start sound on their own.
    ready() {
      if (!context) {
        // An iPhone on silent would otherwise play nothing.
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
        context = new AudioContext();
        volume = new GainNode(context, { gain: level });
        volume.connect(context.destination);
      }
      return context.resume();
    },
    async play() {
      if (!sound || node) return;
      await this.ready();
      if (node) return;
      begin();
      changed(true);
    },
    pause() {
      if (!node) return;
      halt();
      changed(false);
    },
    set volume(v) {
      level = v;
      if (volume) volume.gain.value = v;
    },
    close() {
      halt();
      context?.close();
    },
  };
}
