// A tiny seeded random generator (mulberry32), so a match staged for a screenshot
// always plays out the same way from the same seed. Nothing here reads the clock.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable pick from a list, driven by the seeded generator. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}
