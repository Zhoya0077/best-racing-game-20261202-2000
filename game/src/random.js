// Ember Ridge GP — a small seeded generator.
//
// The scenery is scattered by this generator, so it is the same on every
// run: the same trees, tyre stacks and grandstands in the same places.
// mulberry32 is tiny, fast, and good enough for decoration scatter.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A value in [min, max) from a seeded generator.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// One element picked from a list, by a seeded generator.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A whole number in [min, max] from a seeded generator.
export function intIn(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
