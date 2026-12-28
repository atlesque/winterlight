// The networks, as tools/autoseq/models.py writes them: a line of JSON with a place and shape per name, then floats.
export function readModel(buffer) {
  const bytes = new Uint8Array(buffer),
    end = bytes.indexOf(10);
  if (bytes[0] !== 123 || end < 0) throw new Error('Not a model file: make it with tools/autoseq/models.py');
  const index = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
  return {
    shape: name => index[name].slice(1),
    get(name) {
      const [at, ...shape] = index[name];
      return new Float32Array(
        buffer,
        end + 1 + at * 4,
        shape.reduce((a, b) => a * b, 1),
      );
    },
  };
}
