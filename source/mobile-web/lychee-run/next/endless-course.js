(function (root, factory) {
  'use strict';

  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LycheeV4Course = factory();
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  const DEFAULT_SEED = 42;
  const OPENING_LENGTH = 208;
  const CHUNK_LENGTH = 76;
  const LOOK_AHEAD = 146;
  const KEEP_BEHIND = 27;
  const HURDLE = [1.88, 0.75];
  const BEAM = [2.00, 1.10, 0.94];
  const PLATFORM = [2.12, 2.20];
  const TRAIN = [2.16, 2.45];
  const SHELL = [0.84, 0.90, 0.94];
  const MAGNET = [0.82, 0.80, 0.90];

  function normalizeSeed(seed) {
    return Number.isSafeInteger(seed) ? seed >>> 0 : DEFAULT_SEED;
  }

  function placeObjects(objects, offset, mirror) {
    function put(type, lane, from, to, [width, height, y = 0], launchAt) {
      const object = { type, lane: lane * mirror || 0, y, start: from + offset, end: to + offset, width, height };
      if (launchAt !== undefined) object.launchAt = offset + launchAt;
      objects.push(object);
    }

    function coins(lane, marks, y = 0.86) {
      for (const mark of marks) put('coin', lane, mark, mark, [0.54, 0.54, y]);
    }

    function arc(lane, center) {
      coins(lane, [center - 1.3, center + 1.4], 1.72);
      coins(lane, [center], 2.20);
    }

    return { put, coins, arc };
  }

  function opening(laneWidth) {
    const objects = [];
    const { put, coins, arc } = placeObjects(objects, 0, 1);
    coins(0, [7.2, 9.7, 12.2, 14.7]);
    put('hurdle', 0, 26.8, 27.8, HURDLE);
    arc(0, 27.1);
    coins(0, [34, 36.8, 39.6, 42.4]);
    put('beam', 0, 51, 52, BEAM);
    coins(0, [49.3, 51.3, 53.4, 55.5], .54);

    put('magnet', 0, 63.4, 63.4, MAGNET);
    coins(-1, [65.8, 69, 72.6, 76]);
    coins(1, [67.4, 70.8, 74.3]);
    put('ramp', -1, 76.5, 87.5, [2.28, PLATFORM[1]]);
    put('parked', -1, 87.5, 108.2, PLATFORM);
    coins(-1, [79], 1.34);
    coins(-1, [82.5], 2.04);
    coins(-1, [85.8], 2.70);
    coins(-1, [89.5, 92.5, 95.5, 98.5, 101.5, 104.5, 107.5], 3.06);
    // A parallel sorting gate lets the rider choose roof, duck, or an uninterrupted outer rail.
    put('beam', 0, 90, 91.2, BEAM);
    coins(0, [82.5, 86.2, 89.0, 91.8, 94.6], .54);
    coins(1, [80, 86, 92, 99, 105, 111]);
    coins(-1, [114, 119]);
    coins(0, [113, 118, 122]);

    coins(1, [119.5, 122.5, 125.3]);
    put('shield', 1, 127.8, 127.8, SHELL);
    coins(1, [130.5, 134, 137.6, 141]);
    coins(-1, [142, 147, 152, 157, 162, 167, 172]);
    // The center express has open shoulders before the staggered outbound inspection.
    put('moving', 0, 305, 329, TRAIN);
    coins(1, [149, 154, 159, 165, 170, 176]);
    put('beam', 1, 184, 185.2, BEAM);
    coins(1, [182.3, 184.3, 186.4], .54);
    put('hurdle', -1, 188.5, 189.7, HURDLE);
    arc(-1, 188.7);
    coins(0, [181, 185, 190, 195, 200, 204]);
    coins(1, [193, 199, 205]);
    return objects.map(({ lane, ...object }, id) => ({ ...object, x: lane * laneWidth, id }));
  }

  const encounters = [
    {
      name: 'sorting-fork', safeLane: 1,
      place({ put, coins, arc, rampWidth, advanced }) {
        put('ramp', -1, 18, 30, [rampWidth, PLATFORM[1]]);
        put('parked', -1, 30, 53, PLATFORM);
        put('beam', 0, 34, 35.3, BEAM);
        put('hurdle', 0, 48, 49.2, HURDLE);
        coins(-1, [11, 17]);
        coins(-1, [21], 1.42);
        coins(-1, [25], 2.10);
        coins(-1, [28.5], 2.74);
        coins(-1, [32, 35, 38, 41, 44, 47, 50], 3.06);
        coins(0, [30.5, 33, 35.7, 38.4], .54);
        arc(0, 48.3);
        coins(1, [14, 24, 34, 47, 57, 65]);
        if (advanced) put('beam', -1, 64, 65.3, BEAM);
      }
    },
    {
      name: 'express-weighing', safeLane: 1,
      place({ put, coins, arc, advanced }) {
        put('moving', 0, 67, 90, TRAIN, 13);
        put('hurdle', -1, 34, 35.3, HURDLE);
        put('beam', -1, 50, 51.3, BEAM);
        coins(0, [9, 12, 15, 18]);
        coins(1, [22, 27, 32, 37, 42, 49, 56, 64]);
        arc(-1, 34.3);
        coins(-1, [47.5, 50, 52.4], .54);
        if (advanced) put('hurdle', 0, 68, 69.2, HURDLE);
      }
    },
    {
      name: 'orchard-dispatch', safeLane: 0,
      place({ put, coins, arc, advanced }) {
        put('beam', -1, 28, 29.3, BEAM);
        put('hurdle', 1, 32, 33.2, HURDLE);
        put('parked', -1, 48, 60, PLATFORM);
        coins(0, [16, 25, 36, 45, 55, 65]);
        coins(-1, [24.5, 27, 29.7, 32.4], .54);
        arc(1, 32.4);
        coins(1, [41, 49, 56, 64]);
        if (advanced) put('beam', 1, 54, 55.2, BEAM);
      }
    },
    {
      name: 'crate-slalom', safeLane: -1,
      place({ put, coins, arc, advanced }) {
        put('hurdle', 0, 27, 28.2, HURDLE);
        put('beam', 1, 37, 38.3, BEAM);
        put('parked', 0, 49, 61, PLATFORM);
        coins(-1, [17, 25, 35, 43, 51, 58, 64]);
        arc(0, 27.4);
        coins(1, [33, 35.6, 38.4, 41.2], .54);
        if (advanced) put('hurdle', 1, 59, 60.3, HURDLE);
      }
    },
  ];

  const recovery = {
    name: 'orchard-breath', safeLane: 0,
    place({ put, coins, cycle }) {
      if (cycle % 2 === 0) put('magnet', 0, 19, 19, MAGNET);
      else put('shield', 0, 19, 19, SHELL);
      coins(0, [22, 25, 28, 31, 39, 43, 47, 51, 58, 65]);
      coins(-1, [23.5, 26.5, 29.5, 32.5, 47, 57]);
      coins(1, [25, 28, 31, 40, 50, 58]);
    },
  };

  function random(seed) {
    let current = seed >>> 0;
    return () => {
      current = (Math.imul(current, 1664525) + 1013904223) >>> 0;
      return current / 4294967296;
    };
  }

  function describeChunk(seed, index, rampWidth = 2.28) {
    const groupSize = encounters.length + 1;
    const cycle = Math.floor(index / groupSize);
    const slot = index % groupSize;
    const cycleRandom = random(normalizeSeed(seed) ^ Math.imul(cycle + 1, 0x9e3779b9));
    const order = encounters.slice();
    for (let position = order.length - 1; position > 0; position--) {
      const other = Math.floor(cycleRandom() * (position + 1));
      [order[position], order[other]] = [order[other], order[position]];
    }
    const chunkRandom = random(normalizeSeed(seed) ^ Math.imul(index + 1, 0x85ebca6b));
    const pattern = order[slot] || recovery;
    const mirror = chunkRandom() < 0.5 ? -1 : 1;
    const shift = Math.floor(chunkRandom() * 5) - 2;
    const start = OPENING_LENGTH + index * CHUNK_LENGTH;
    const objects = [];
    pattern.place({ ...placeObjects(objects, start + shift, mirror), rampWidth, advanced: cycle > 0, cycle });
    return { name: pattern.name, start, end: start + CHUNK_LENGTH, safeLane: pattern.safeLane * mirror || 0, objects };
  }

  function stream({ seed, laneWidth, approachSpeed, firstId, rampWidth }) {
    let index = 0;
    let nextId = firstId;
    function advance(objects, contacts, distance, dt) {
      while (OPENING_LENGTH + index * CHUNK_LENGTH <= distance + LOOK_AHEAD) {
        for (const item of describeChunk(seed, index++, rampWidth).objects) {
          const { lane, ...object } = item;
          objects.push({ ...object, x: lane * laneWidth, id: nextId++ });
        }
      }
      for (let offset = objects.length - 1; offset >= 0; offset--) {
        const object = objects[offset];
        if (object.type === 'moving' && (object.launchAt === undefined || distance >= object.launchAt)) {
          object.start -= approachSpeed * dt;
          object.end -= approachSpeed * dt;
        }
        if (object.end >= distance - KEEP_BEHIND) continue;
        contacts.delete(object.id);
        objects.splice(offset, 1);
      }
    }
    return { advance };
  }

  return { opening, OPENING_LENGTH, CHUNK_LENGTH, describeChunk, normalizeSeed, stream };
});
