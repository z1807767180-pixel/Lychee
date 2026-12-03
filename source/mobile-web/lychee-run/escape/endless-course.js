(function (root, factory) {
  'use strict';

  if (typeof module === 'object' && module.exports) module.exports = factory(require('../next/endless-course.js'),require('./market-thirty.js'));
  else root.LycheeV6Course = factory(root.LycheeV4Course,root.LycheeMarketThirty);
})(typeof window === 'object' ? window : globalThis, function (base, marketThirty) {
  'use strict';

  const { OPENING_LENGTH, CHUNK_LENGTH, normalizeSeed } = base;
  const LOOK_AHEAD = 146;
  const KEEP_BEHIND = 27;
  const STEP = 1 / 120;
  const GRAVITY = 22;
  const RUN_JUMP_SPEED = 9.4;
  const normalJumpSpeed = 8.35;
  const NORMAL_JUMP_APEX = normalJumpSpeed / GRAVITY - STEP / 2;
  const SPRING_JUMP_SPEED = 14;
  const RUN_START_SPEED = 6.3;
  const RUN_SPEED_PER_METER = 0.006;
  const RUN_SPEED_LIMIT = 12.2;
  const FIVE_COURSE = 'five-course';
  const FRUIT_BEAT_SECONDS = 0.24;
  const COIN = [0.54, 0.54, 0.86];
  const HURDLE = [1.88, 0.75];
  const LOW_HURDLE_HEIGHT = 0.66;
  const V8_HURDLE = [1.88, 0.62];
  const BEAM = [2.00, 1.10, 0.94];
  const PLATFORM = [2.12, 2.20];
  const TRAIN = [2.16, 2.45];
  const SHELL = [0.84, 0.90, 0.94];
  const MAGNET = [0.82, 0.80, 0.90];
  const BOARD = [0.92, 0.36, 0.74];
  const SPRING = [0.84, 0.96, 0.84];
  const FLIGHT = [1.02, 0.90, 0.94];
  const SHOES = [0.82, 0.57, 0.90];
  const MULTIPLIER = [0.76, 0.76, 0.92];
  const SUPER_SHOES = Object.freeze({ duration: 10, height: 4.5 });
  const V14_BOOSTS = Object.freeze({ magnetSeconds: 12, flightSeconds: 10, shoesSeconds: 12, multiplierSeconds: 12, boardSeconds: 20 });
  const ADVANCED_GEAR = new Set(['board', 'spring', 'flight']);
  const EXPRESS_START_SPEED = 8.8;
  const EXPRESS_LIMIT_SPEED = 9.6;
  const EXPRESS_WARNING_DISTANCE = 51;
  const WALL_WARNING_DISTANCE = 61;
  const WALL_LOOK_AHEAD = 226;
  const WALLED_APPROACH_SECONDS = 2.12;
  const WALL_WIDTH = 2.54;
  const CENTER_WALL_WIDTH = 2.42;
  const WALL_HEIGHT = 2.94;
  const BASE_PACE = { start: RUN_START_SPEED, limit: RUN_SPEED_LIMIT, rise: RUN_SPEED_PER_METER, trainStart: EXPRESS_START_SPEED,
    trainLimit: EXPRESS_LIMIT_SPEED };
  const FIVE_PACE = { start: 9, limit: 15.2, rise: .0041, trainStart: 13.6, trainLimit: 20.8 };
  const SWITCH_SECONDS = .19;
  const TRACK_CLEARANCE = .32;
  const OBSTACLES = new Set(['hurdle', 'beam', 'ramp', 'parked', 'moving', 'cart']);
  // REA Web runs at a 35/9 lane pitch. These are its measured web dimensions
  // normalized to our 2.5 lane pitch, then rounded for the authored rail kit.
  const PROPORTIONS = {
    hurdle: { width: 2.464, height: 1.632, length: 1.941 },
    beam: { width: 2.477, height: 2.850, y: 1.029, length: 1.891, postWidth: .20 },
    parked: { width: 2.442, height: 3.502, length: 7.084 },
    moving: { width: 2.305, height: 3.464, length: 21.566 },
    ramp: { width: 2.487, height: 3.502, length: 7.996 },
  };
  const V14_BARRIERS = {
    hurdle: { ...PROPORTIONS.hurdle, width: 1.55, height: .86, length: .4 },
    beam: { ...PROPORTIONS.beam, width: 1.625, height: 2.45, length: .52, postWidth: .14 },
  };
  const CART = { width: 1.72, height: 2.42, length: 1.60 };
  const V12_GRAVITY = 25;
  const V12_JUMP_SPEED = Math.sqrt(2 * V12_GRAVITY * 2.28);
  const V17_JUMP_SPEED = Math.sqrt(2 * V12_GRAVITY * 2.02);
  const SHOE_JUMP_SPEED = Math.sqrt(2 * V12_GRAVITY * SUPER_SHOES.height);
  const V12_JUMP_APEX = V12_JUMP_SPEED / V12_GRAVITY - STEP / 2;
  const V17_JUMP_APEX = V17_JUMP_SPEED / V12_GRAVITY - STEP / 2;
  const V12_FLIGHT_HEIGHT = 36 / 7;
  const V12_ROOF_GAP = 2.35;
  const V12_OUTER_WALL_SHIFT = .23;
  // The midpoint on each crossing is a real pickup, reached halfway through one swipe.
  const FOLD_PATH = [
    [0, 0], [.19, 0], [.38, 0], [.56, -.5], [.655, -1], [.84, -1], [1.025, -1],
    [1.205, -.5], [1.30, 0], [1.49, 0], [1.68, 0], [1.86, .5], [1.955, 1], [2.14, 1],
    [2.325, 1], [2.505, .5], [2.60, 0], [2.79, 0], [2.98, 0],
  ];
  const FLIGHT_WEAVE = [
    0, 0, 0, -.5, -1, -1, -1, -1, -1, -1, -.5, 0, 0, 0, 0, 0,
    .5, 1, 1, 1, 1, 1, 1, .5, 0, 0, 0, 0, 0, 0, 0, 0,
  ];

  function selectedPace(edition, presentationVersion, courseTuning) {
    return edition === 14 && presentationVersion === 17 && courseTuning === FIVE_COURSE ? FIVE_PACE : BASE_PACE;
  }

  function soloSpeed(distance, pace = BASE_PACE) {
    return Math.min(pace.limit, pace.start + distance * pace.rise);
  }

  function travelTime(from, to, pace = BASE_PACE) {
    const limitAt = (pace.limit - pace.start) / pace.rise;
    const capped = Math.min(to, limitAt);
    const acceleration = from < capped
      ? Math.log(soloSpeed(capped, pace) / soloSpeed(from, pace)) / pace.rise : 0;
    return acceleration + Math.max(0, to - Math.max(from, limitAt)) / pace.limit;
  }

  function afterTime(from, seconds, pace = BASE_PACE) {
    const limitAt = (pace.limit - pace.start) / pace.rise;
    if (from >= limitAt) return from + seconds * pace.limit;
    const rising = Math.min(seconds, travelTime(from, limitAt, pace));
    return from + soloSpeed(from, pace) * Math.expm1(pace.rise * rising) / pace.rise
      + (seconds - rising) * pace.limit;
  }

  function jumpFruitHeight(time, speed, gravity = GRAVITY) {
    return .73 + speed * time - gravity * time * (time + STEP) / 2;
  }

  function object(type, lane, start, end, [width, height, y = 0]) {
    return { type, lane, start, end, width, height, y };
  }

  function courseWriter(start, objects, rulesVersion, presentationVersion, seed = 0, pace = BASE_PACE) {
    const tuned = pace === FIVE_PACE;
    const speedAt = position => soloSpeed(position, pace);
    const adaptiveFruit = presentationVersion === 15 && rulesVersion === 14;
    const stationObstacles = presentationVersion === 17 && rulesVersion === 14;
    const fixedFruit = (presentationVersion === 16 || stationObstacles) && rulesVersion === 14;
    const groupedFruit = adaptiveFruit || fixedFruit;
    function put(type, lane, from, to, dimensions, launchAt) {
      const item = object(type, lane, start + from, start + to, dimensions);
      if (launchAt !== undefined) item.launchAt = start + launchAt;
      if (rulesVersion >= 12 && (type === 'hurdle' || type === 'beam')) {
        const { length, ...geometry } = (rulesVersion >= 14 ? V14_BARRIERS : PROPORTIONS)[type];
        Object.assign(item, geometry);
        item.end = item.start + length;
        const crate = type === 'hurdle';
        if (stationObstacles && (start === 0 || seededWord(seed, Math.round(item.start * 100), (crate ? 227 : 983) + lane) % 2 === 0)) {
          item.variant = crate ? 'fruit-crates' : 'sorting-rack';
        }
      }
      objects.push(item);
      return item;
    }

    function cart(lane, at) {
      return Object.assign(put('cart', lane, at, at + CART.length, [CART.width, CART.height]), { variant: 'loading-cart' });
    }

    function fruit(lane, offset, y = COIN[2]) {
      return put('coin', lane, offset, offset, [COIN[0], COIN[1], y]);
    }

    function line(lane, marks, finish = true) {
      const items = marks.map(mark => fruit(lane, mark));
      if (finish) items[items.length - 1].lineEnd = true;
    }

    function roll(lane, at, marks) {
      for (const [index, mark] of marks.entries()) {
        const item = fruit(lane, mark, .54);
        if (!groupedFruit) continue;
        item.rollBand = start + at;
        if (index === marks.length - 1) item.lineEnd = true;
      }
    }

    function five(lane, from) {
      const speed = speedAt(start + from);
      const beatSeconds = rulesVersion === 8 ? .225 - .045 * (speed - RUN_START_SPEED) / (RUN_SPEED_LIMIT - RUN_START_SPEED)
        : FRUIT_BEAT_SECONDS;
      const beat = speed * beatSeconds;
      line(lane, Array.from({ length: 5 }, (_, index) => from + index * beat));
    }

    function groundLine(lane, marks, from = marks[0]) {
      if (rulesVersion >= 7) five(lane, from);
      else line(lane, marks);
    }

    function weave(from, side, at) {
      const band = start + at;
      const spacing = 2.25;
      const beats = [0, 1, 2.8, 3.8, 4.8, 6.6, 7.6];
      for (const [index, beat] of beats.entries()) {
        const item = fruit(index < 2 || index > 4 ? from : side, at + beat * spacing);
        item.weaveBand = band;
        if (index === beats.length - 1) item.lineEnd = true;
      }
    }

    function ten(lane, from) {
      const band = start + from;
      if (rulesVersion >= 12) {
        for (let index = 0; index < 6; index++) {
          const item = fruit(lane, from + index * 2.25);
          item.groundBand = band;
          if (index === 5) item.lineEnd = true;
        }
        return;
      }
      const beat = .22 - .05 * (soloSpeed(band) - RUN_START_SPEED) / (RUN_SPEED_LIMIT - RUN_START_SPEED);
      // Re-evaluate speed at each pickup so acceleration does not shorten the current row.
      let at = from;
      for (let index = 0; index < 10; index++) {
        const item = fruit(lane, at);
        item.groundBand = band;
        if (index === 9) item.lineEnd = true;
        at += soloSpeed(start + at) * beat;
      }
    }

    function express(lane, launch, length, readSeconds = 1.86) {
      if (rulesVersion >= 10) {
        launch -= speedAt(start + launch) * Math.max(0, WALLED_APPROACH_SECONDS - readSeconds);
        readSeconds = Math.max(WALLED_APPROACH_SECONDS, readSeconds);
      }
      const speed = speedAt(start + launch);
      const approachSpeed = pace.trainStart + (pace.trainLimit - pace.trainStart)
        * (speed - pace.start) / (pace.limit - pace.start);
      if (tuned) readSeconds -= .30 * (speed - pace.start) / (pace.limit - pace.start);
      const readDistance = tuned
        ? afterTime(start + launch, readSeconds, pace) - (start + launch) + approachSpeed * readSeconds
        : (speed + approachSpeed) * readSeconds;
      const front = launch + readDistance;
      if (rulesVersion >= 12) length = PROPORTIONS.moving.length;
      const dimensions = rulesVersion >= 12 ? [PROPORTIONS.moving.width, PROPORTIONS.moving.height] : TRAIN;
      const item = put('moving', lane, front, front + length, dimensions, launch);
      Object.assign(item, { approachSpeed, readDistance });
      return item;
    }

    function wall(lane, from, to, legacyDimensions, shoeLanding = false) {
      const dimensions = rulesVersion >= 12 ? [lane === 0 ? 2.08 : PROPORTIONS.parked.width, PROPORTIONS.parked.height]
        : rulesVersion === 10 ? [lane === 0 ? CENTER_WALL_WIDTH : WALL_WIDTH, WALL_HEIGHT] : legacyDimensions;
      const freightWall = tuned && lane !== 0 && !shoeLanding;
      const item = put('parked', lane, from, to, freightWall ? [2.83, 4.15] : dimensions);
      if (rulesVersion >= 10) item.trainWall = true;
      if (rulesVersion >= 12 && lane !== 0 && !freightWall) item.xOffset = -lane * V12_OUTER_WALL_SHIFT;
      return item;
    }

    function arc(lane, hurdleStart, hurdleEnd) {
      if (rulesVersion >= 14) {
        const band = start + hurdleStart;
        const center = band + V14_BARRIERS.hurdle.length / 2;
        const takeoff = center - speedAt(center) * (stationObstacles ? V17_JUMP_APEX : V12_JUMP_APEX);
        const beats = stationObstacles ? [-.20, .012, .224, .436, .648, .86]
          : fixedFruit ? [-.22, .005, .23, .455, .68, .905] : [-.22, -.105, .19, .41, .56, .94];
        const fixedHeights = stationObstacles ? [COIN[2], 1.51, 2.23, 2.50, 1.42, .70] : [COIN[2], 1.55, 2.34, 2.72, 1.49, .70];
        const shoeBeats = [-.22, -.145, .25, .47, .70, 1.25];
        const shoeHeights = [null, null, .35, .56, .87, null];
        const position = time => time >= 0 ? afterTime(takeoff, time, pace) : takeoff + speedAt(takeoff) * time;
        const firstGuide = position(beats[0]);
        for (const [index, time] of beats.entries()) {
          const mark = position(time);
          const onGround = time < 0 || time > .85;
          // The last arc fruit sits lower in the pickup volume to accept takeoff at either lead fruit.
          const arcTime = time === .56 ? .675 : time;
          const height = fixedFruit ? fixedHeights[index] : onGround ? COIN[2] : jumpFruitHeight(arcTime, V12_JUMP_SPEED, V12_GRAVITY);
          const item = fruit(lane, mark - start, height);
          Object.assign(item, { arcBand: band, arcPhase: index < 2 ? 'lead' : onGround ? 'exit' : 'air' });
          if (adaptiveFruit) {
            const shoeTime = shoeHeights[index];
            const shoeHeight = shoeTime === null ? COIN[2] : jumpFruitHeight(shoeTime, SHOE_JUMP_SPEED, V12_GRAVITY);
            item.arcAlternatives = { lead: firstGuide, normal: { start: mark, y: height },
              shoes: { start: position(shoeBeats[index]), y: shoeHeight } };
          }
          if (time > .85) item.lineEnd = true;
        }
        return;
      }
      if (rulesVersion >= 12) {
        const apex = hurdleStart + PROPORTIONS.hurdle.length / 2;
        const speed = soloSpeed(start + apex);
        for (const time of [.115, .235, .35, .477, .609, .725]) {
          const mark = apex + (time - V12_JUMP_APEX) * speed;
          fruit(lane, mark, jumpFruitHeight(time, V12_JUMP_SPEED, V12_GRAVITY)).arcBand = start + hurdleStart;
        }
        return;
      }
      const apex = (hurdleStart + hurdleEnd) / 2;
      const speed = soloSpeed(start + apex);
      const apexTime = rulesVersion >= 7 ? NORMAL_JUMP_APEX : .42;
      const jumpSpeed = rulesVersion >= 7 ? normalJumpSpeed : RUN_JUMP_SPEED;
      const fruitTimes = rulesVersion >= 7 ? [.15, apexTime, .60] : [.20, .42, .66];
      for (const time of fruitTimes) {
        const mark = apex + (time - apexTime) * speed;
        fruit(lane, mark, jumpFruitHeight(time, jumpSpeed));
      }
    }

    return { put, fruit, line, roll, five, groundLine, arc, ten, weave, express, wall, cart, groupedFruit, speedAt };
  }

  function fruitGroup(item, lane) {
    const fixed = item.flightBand !== undefined ? ['flight', item.flightBand]
      : item.weaveBand !== undefined ? ['weave', item.weaveBand] : null;
    if (fixed) return fixed[0] + ':' + fixed[1].toFixed(4);
    const tracks = [['ground', item.groundBand], ['arc', item.arcBand], ['roof', item.roofBand],
      ['ramp', item.rampBand], ['roll', item.rollBand]];
    const kind = tracks.find(([, mark]) => mark !== undefined);
    return kind ? kind[0] + ':' + lane + ':' + kind[1].toFixed(4) : undefined;
  }

  function placeCourseObject(item, laneWidth, id, presentationVersion) {
    const { lane, ...placed } = item;
    const group = [15, 16, 17].includes(presentationVersion) && item.type === 'coin' ? fruitGroup(item, lane) : undefined;
    return { ...placed, x: lane * laneWidth + (placed.xOffset ?? 0), id, ...(group ? { fruitGroup: group } : {}) };
  }

  function placeGroundFold(writer, start, objects, first, last = first) {
    const windows = reservations({ objects, start }, FIVE_PACE);
    for (let at = first; at <= last; at += .25) {
      const band = start + at;
      const points = FOLD_PATH.map(([seconds, lane]) => ({ lane, d: afterTime(band, seconds, FIVE_PACE) }));
      const safe = points.every(({ lane, d }, index) => {
        const before = points[index - 1] ?? points[0];
        const lower = Math.floor(Math.min(before.lane, lane));
        const upper = Math.ceil(Math.max(before.lane, lane));
        return !crossing(lower, upper).some(rail => blocked(windows, rail, before.d - .55, d + .55));
      });
      if (!safe) continue;
      for (const [index, { lane, d }] of points.entries()) {
        const item = writer.fruit(lane, d - start);
        item.weaveBand = band;
        if (index === points.length - 1) item.lineEnd = true;
      }
      return;
    }
  }

  function opening(laneWidth, { advancedGear = true, rulesVersion = 6 } = {}) {
    const objects = base.opening(laneWidth);
    if (rulesVersion === 7) {
      const route = objects.map(({ x, id, ...item }) => ({ ...item, lane: Math.round(x / laneWidth) }));
      const tuned = tuneGroundAndArcs({ start: 0, objects: route }, rulesVersion);
      const { five } = courseWriter(0, tuned, rulesVersion);
      // Leave quiet track before the first jump and each obstacle or equipment decision.
      [7.2, 17.5, 34, 112.2, 136, 181, 196].forEach(mark => five(0, mark));
      [65.8, 114, 143, 160, 177].forEach(mark => five(-1, mark));
      [67.4, 81, 101, 115.6, 131.1, 152, 171, 193].forEach(mark => five(1, mark));
      return tuned.map(({ lane, ...item }, id) => ({ ...item, x: lane * laneWidth, id }));
    }
    const originalShield = objects.find(item => item.type === 'shield');
    // The v6 route keeps the extra early shield for existing seed replays.
    objects.push({ ...originalShield, x: 0, start: 64.9, end: 64.9, id: objects.length });
    if (advancedGear) return objects;
    return objects.filter(item => !ADVANCED_GEAR.has(item.type)).map((item, id) => ({ ...item, id }));
  }

  function seededWord(seed, index, channel) {
    let value = normalizeSeed(seed) ^ Math.imul(index + 1, 0x9e3779b9) ^ channel;
    value = Math.imul(value ^ value >>> 16, 0x7feb352d);
    value = Math.imul(value ^ value >>> 15, 0x846ca68b);
    return (value ^ value >>> 16) >>> 0;
  }

  function roofGeometry(lane, start, rampStart, chain, edition = 9, wagonLength = PROPORTIONS.parked.length) {
    const scaled = edition >= 12;
    const top = rampStart + (scaled ? PROPORTIONS.ramp.length : 11.7);
    const cars = scaled
      ? Array.from({ length: 4 }, (_, index) => {
        const leading = index * (wagonLength + V12_ROOF_GAP);
        return [leading, leading + wagonLength];
      }) : [[0, 6.5], [8.85, 15.60], [17.95, 24.55], [26.90, 32.65]];
    return {
      lane, chain, height: scaled ? PROPORTIONS.parked.height : PLATFORM[1],
      ramp: { start: start + rampStart, end: start + top },
      wagons: cars.map(([from, to]) => ({ start: start + top + from, end: start + top + to })),
    };
  }

  function roofObjects(writer, blockStart, roof, rampWidth, edition = 9) {
    const { lane, ramp, wagons, height, chain } = roof;
    const scaled = edition >= 12;
    const rampItem = writer.put('ramp', lane, ramp.start - blockStart, ramp.end - blockStart,
      [scaled ? PROPORTIONS.ramp.width : rampWidth, height]);
    Object.assign(rampItem, { roofChain: chain, roofRamp: true });
    for (const [index, wagon] of wagons.entries()) {
      const wagonItem = writer.put('parked', lane, wagon.start - blockStart, wagon.end - blockStart,
        scaled ? [PROPORTIONS.parked.width, height] : PLATFORM);
      Object.assign(wagonItem, { roofChain: chain, roofWagon: index + 1 });
      const centers = scaled
        ? Array.from({ length: wagon.fruitCount ?? 4 }, (_, i) => Number((1.04 + 1.414 * i).toFixed(3)))
        : [1.20, 3.72];
      for (const offset of centers) {
        const item = writer.fruit(lane, wagon.start - blockStart + offset, height + (scaled ? .53 : .86));
        item.roofChain = chain;
        if (scaled) item.roofBand = wagon.start;
        if (writer.groupedFruit && offset === centers.at(-1)) item.lineEnd = true;
      }
    }
    for (const ratio of [.23, .52, .81]) {
      const item = writer.fruit(lane, ramp.start - blockStart + (ramp.end - ramp.start) * ratio, COIN[2] + ratio * height);
      item.roofChain = chain;
      if (writer.groupedFruit) {
        item.rampBand = ramp.start;
        if (ratio === .81) item.lineEnd = true;
      }
    }
  }

  function shoeRoof(writer, blockStart, lane, from, to, pickupAt) {
    const car = writer.wall(lane, from, to, PLATFORM, true);
    const speed = writer.speedAt(car.start);
    const launchAt = from - speed * .49;
    const changeAt = launchAt + speed * .24;
    const roofBand = car.start;
    for (let index = 0; index < 4; index++) {
      const item = writer.fruit(lane, from + 5.6 + index * 1.414, car.height + .53);
      Object.assign(item, { roofBand, xOffset: car.xOffset, requiresGear: true });
      if (index === 3) item.lineEnd = true;
    }
    return { lane, pickupAt: blockStart + pickupAt, start: car.start, end: car.end,
      launchAt: blockStart + launchAt, changeAt: blockStart + changeAt, returnAt: car.end - 3, roofBand };
  }

  const STATION_SEED = 24;
  const STATION_INTRO_END = 132;
  const STATION_ODOMETER_SCALE = .70;
  const STATION_FINISH = 2500 / STATION_ODOMETER_SCALE;
  const STATION_ARRIVAL_START = OPENING_LENGTH + Math.floor((STATION_FINISH - OPENING_LENGTH) / CHUNK_LENGTH) * CHUNK_LENGTH;
  const STATION_SAMPLE = Object.freeze({
    name: 'station-sample', theme: 'loading', variant: 0, start: 0, end: STATION_FINISH, earlyLane: 1,
    firstExit: 19, secondExit: 42, firstHurdle: 46, firstHurdleLength: V14_BARRIERS.hurdle.length,
    centerCar: { start: 36, end: 67 }, secondHazard: 91, magnetAt: 105,
    roof: { lane: 1, chain: 'station-loading-deck', height: PROPORTIONS.parked.height,
      ramp: { start: 53, end: 61 }, wagons: [{ start: 61, end: 77, fruitCount: 8 }] },
  });

  function stationOpeningObjects(advancedGear) {
    const plan = STATION_SAMPLE;
    const objects = [];
    const writer = courseWriter(0, objects, 14, 17, STATION_SEED, FIVE_PACE);
    const { put, fruit, ten, arc, wall, roll } = writer;
    wall(1, -11, plan.firstExit, PLATFORM).arrivalWall = true;
    wall(-1, -11, plan.secondExit, PLATFORM).arrivalWall = true;
    wall(0, plan.centerCar.start, plan.centerCar.end, PLATFORM);
    ten(0, 5);
    for (const [lane, at] of [[0, 21.2], [.5, 23.4], [1, 25.3], [1, 27.55], [1, 29.8]]) {
      const item = fruit(lane, at);
      item.weaveBand = 21.2;
      if (at === 29.8) item.lineEnd = true;
    }
    put('hurdle', 1, plan.firstHurdle, plan.firstHurdle + plan.firstHurdleLength, V8_HURDLE);
    arc(1, plan.firstHurdle, plan.firstHurdle + plan.firstHurdleLength);
    roofObjects(writer, 0, plan.roof, PROPORTIONS.ramp.width, 14);
    put('beam', 1, plan.secondHazard, plan.secondHazard + V14_BARRIERS.beam.length, BEAM);
    roll(1, plan.secondHazard, [89.7, 91, 92.3]);
    if (advancedGear) put('magnet', 1, plan.magnetAt, plan.magnetAt, MAGNET);
    for (const start of [109.5, 120]) {
      for (let index = 0; index < 4; index++) {
        const item = fruit(index % 2 === 0 ? 0 : 1, start + index * 1.9);
        item.weaveBand = start;
        if (index === 3) item.lineEnd = true;
      }
    }
    return objects;
  }

  // The short first delivery opens into an interchange: a stopped outer train
  // and a center-bound fruit line lead the player into the full freight route.
  function stationInterchange() {
    const start = STATION_INTRO_END;
    const objects = [];
    const w = courseWriter(start, objects, 14, 17, STATION_SEED, FIVE_PACE);
    w.wall(-1, 4, 23, PLATFORM);
    w.ten(1, 5.8);
    for (const [i, lane] of [1, 1, .5, 0, 0, 0].entries()) {
      const item = w.fruit(lane, 24 + 2.25 * i);
      item.weaveBand = start + 24;
      if (i === 5) item.lineEnd = true;
    }
    w.wall(1, 42, 66, PLATFORM);
    w.express(-1, 27, PROPORTIONS.moving.length, 2.25);
    w.ten(0, 44);
    w.put('beam', 0, 65, 65 + V14_BARRIERS.beam.length, BEAM);
    w.roll(0, 65, [63.8, 65, 66.5]);
    return { name:'transfer-siding', theme:'dispatch', start, end:OPENING_LENGTH, safeLane:0, objects,
      navigation:[{ at:start + 27.5, lane:0 }, { at:start + 65 - w.speedAt(start + 65)*.35, action:'slide' }] };
  }

  const stationIntro = { ...STATION_SAMPLE, end:STATION_INTRO_END, safeLane:1,
    objects:stationOpeningObjects(true), navigation:[{at:22.55,lane:1}, {at:42.65,action:'jump'}, {at:88.98,action:'slide'}] };
  const stationTransfer = stationInterchange();
  const arrivalObjects = [];
  const arrivalWriter = courseWriter(STATION_ARRIVAL_START, arrivalObjects, 14, 17, STATION_SEED, FIVE_PACE);
  arrivalWriter.line(-1, [1.5, 3.75, 6, 8.25]);
  const stationArrival = { name:'station-arrival', theme:'loading', start:STATION_ARRIVAL_START,
    end:STATION_FINISH, safeLane:-1, objects:arrivalObjects, navigation:[] };

  // Keep the fixed delivery route stable while checking each hand-off at the new pace.
  const STATION_ENCOUNTERS = [
    'flight-orchard', 'orchard-breath', 'orchard-dispatch', 'loading-yield', 'crate-slalom',
    'orchard-breath', 'crate-slalom', 'loading-yield', 'sorting-fork', 'crate-slalom',
    'shoe-siding', 'orchard-breath', 'loading-yield', 'sorting-fork', 'crate-slalom',
    'express-weighing', 'flight-orchard', 'orchard-breath', 'station-dispatch-exit', 'crate-slalom',
    'sorting-fork', 'loading-yield', 'orchard-dispatch', 'orchard-breath', 'crate-slalom',
    'shoe-siding', 'sorting-fork', 'crate-slalom', 'loading-yield', 'orchard-breath',
    'flight-orchard', 'loading-yield', 'orchard-breath', 'crate-slalom', 'sorting-fork',
    'orchard-breath', 'crate-slalom', 'shoe-siding', 'orchard-dispatch', 'loading-yield',
    'crate-slalom', 'orchard-breath', 'sorting-fork', 'loading-yield'
  ];

  function stationSectionAt(distance, rampWidth = 2.28) {
    if (distance < STATION_INTRO_END) return stationIntro;
    if (distance < OPENING_LENGTH) return stationTransfer;
    if (distance >= STATION_ARRIVAL_START) return stationArrival;
    const index = Math.floor((distance - OPENING_LENGTH) / CHUNK_LENGTH);
    return describeExpressChunk(STATION_SEED, index, rampWidth, 14, 17, FIVE_PACE, STATION_ENCOUNTERS);
  }

  function describeOpening(seed, { edition = 8, presentationVersion, courseMode } = {}) {
    if (courseMode === 'market-thirty') return marketThirtySectionAt(seed,0);
    if (courseMode === 'market-five') return marketSectionAt(seed,0);
    if (courseMode === STATION_SAMPLE.name) return STATION_SAMPLE;
    const variant = seededWord(seed, 0, 17) % 3;
    const earlyLane = seededWord(seed, 0, 31) % 2 ? 1 : -1;
    const scaled = [12, 13, 14].includes(edition);
    const walled = edition === 10 || scaled;
    const firstHurdle = 29.8 + variant * 1.75;
    return {
      name: ['roof-siding', 'fruit-yard', 'passing-siding'][variant],
      theme: ['loading', 'sorting', 'dispatch'][variant],
      start: 0, end: OPENING_LENGTH, variant, earlyLane,
      firstExit: 16.8 + .6 * (seededWord(seed, 0, 47) % 5) + (walled ? 2.6 : 0),
      secondExit: 27.5 + .75 * (seededWord(seed, 0, 59) % 5) + (walled ? 3.4 : 0),
      firstHurdle,
      secondHazard: 49.8 + variant * 2.15,
      ...(edition === 9 || walled
        ? { roof: roofGeometry(-earlyLane, 0, 83.5, 'arrival-roofs', edition) } : {}),
      ...(edition === 10 ? { wallWidth: WALL_WIDTH, wallHeight: WALL_HEIGHT } : {}),
      ...(scaled ? { wallWidth: PROPORTIONS.parked.width, wallHeight: PROPORTIONS.parked.height,
        wallOffset: V12_OUTER_WALL_SHIFT, firstHurdleLength: (edition === 14 ? V14_BARRIERS : PROPORTIONS).hurdle.length } : {}),
      ...(edition >= 13 ? { shoesAt: firstHurdle + 5.6, shoesLane: -earlyLane } : {}),
      ...(edition === 14 && presentationVersion === 17 ? { firstCart: { lane: 0, start: 189.8 + variant,
        end: 189.8 + variant + CART.length, exitLane: earlyLane, changeAt: 184.9 + variant, returnAt: 200.5 } } : {}),
    };
  }

  const gearDimensions = { magnet: MAGNET, shield: SHELL, board: BOARD, spring: SPRING, flight: FLIGHT,
    shoes: SHOES, multiplier: MULTIPLIER };

  function openingGear(seed, earlyLane) {
    const types = ['magnet', 'shield', 'board'];
    const first = seededWord(seed, 0, 73) % 3;
    const next = (first + 1 + seededWord(seed, 0, 89) % 2) % 3;
    return [
      { type: types[first], lane: seededWord(seed, 0, 97) % 2 ? earlyLane : 0,
        at: 95.2 + 2.05 * (seededWord(seed, 0, 109) % 6) },
      { type: types[next], lane: seededWord(seed, 0, 121) % 2 ? -earlyLane : 0,
        at: 146.3 + 2.2 * (seededWord(seed, 0, 137) % 6) },
    ];
  }

  function openingV8(seed, laneWidth, advancedGear) {
    const { earlyLane, variant, firstExit, secondExit, firstHurdle, secondHazard } = describeOpening(seed);
    const farLane = -earlyLane;
    const objects = [];
    const { put, five, line, fruit, arc } = courseWriter(0, objects, 8);
    const arrivalWagon = [2.24, 2.45];
    put('parked', earlyLane, -3.25, firstExit, arrivalWagon).arrivalWall = true;
    put('parked', farLane, -3.25, secondExit, arrivalWagon).arrivalWall = true;
    five(0, 5.9);
    five(0, 16.1);
    five(earlyLane, firstExit + 1.9);
    put('hurdle', 0, firstHurdle, firstHurdle + .88, V8_HURDLE);
    arc(0, firstHurdle, firstHurdle + .88);
    five(farLane, secondExit + 2.6);
    five(0, firstHurdle + 6.9);

    put('parked', farLane, 45.2 + variant * 1.2, 62.9 + variant * 1.75, PLATFORM);
    if (variant === 0) {
      put('beam', earlyLane, secondHazard, secondHazard + .98, BEAM);
      [secondHazard - 1.5, secondHazard, secondHazard + 1.8].forEach(at => fruit(earlyLane, at, .54));
    } else if (variant === 1) {
      put('hurdle', earlyLane, secondHazard, secondHazard + .88, V8_HURDLE);
      arc(earlyLane, secondHazard, secondHazard + .88);
    } else {
      put('moving', earlyLane, 69, 85.5, TRAIN, 36.7);
    }
    five(0, 49.9 + variant);
    const centerLaunch = 64.2 + variant * 1.1;
    put('moving', 0, centerLaunch + 31.7, centerLaunch + 53.2, TRAIN, centerLaunch);
    five(earlyLane, 68.5 + variant);
    five(earlyLane, 81.3 + variant);

    put('ramp', farLane, 83.5, 95.2, [2.28, PLATFORM[1]]);
    put('parked', farLane, 95.2, 113.5, PLATFORM);
    fruit(farLane, 86.2, 1.33);
    fruit(farLane, 89.6, 1.96);
    fruit(farLane, 93, 2.60);
    [97.4, 100.55, 103.7, 106.85, 110].forEach(at => fruit(farLane, at, 3.06));
    five(0, 105.5);
    const lateHurdle = 115.9 + variant * 1.4;
    put('hurdle', earlyLane, lateHurdle, lateHurdle + .96, V8_HURDLE);
    arc(earlyLane, lateHurdle, lateHurdle + .96);
    five(farLane, 120 + variant);
    const sortingBeam = 133.4 + variant * 1.2;
    put('beam', 0, sortingBeam, sortingBeam + 1.05, BEAM);
    [sortingBeam - .95, sortingBeam + .45, sortingBeam + 2.2].forEach(at => fruit(0, at, .54));
    five(farLane, 139.9);
    put('parked', farLane, 159.6 + variant, 173.4 + variant, PLATFORM);
    put('moving', earlyLane, 191.4 + variant, 211.8 + variant, TRAIN, 158.1 + variant);
    const dispatchHurdle = 178.7 + variant;
    put('hurdle', 0, dispatchHurdle, dispatchHurdle + .96, V8_HURDLE);
    arc(0, dispatchHurdle, dispatchHurdle + .96);
    line(0, [146.1,148.7], false);
    line(earlyLane, [153.6, 156.2, 158.8], false);
    line(0, [164.0, 166.7]);
    five(farLane, 181.5 + variant);
    five(0, 194.6);
    for (const { type, lane, at } of openingGear(seed, earlyLane)) {
      if (advancedGear || !ADVANCED_GEAR.has(type)) put(type, lane, at, at, gearDimensions[type]);
    }
    return objects.map(({ lane, ...item }, id) => ({ ...item, x: lane * laneWidth, id }));
  }

  function openingExpress(seed, laneWidth, advancedGear, edition, presentationVersion, pace) {
    const { earlyLane, variant, firstExit, secondExit, firstHurdle, secondHazard, roof, shoesAt, firstCart } =
      describeOpening(seed, { edition, presentationVersion });
    const walled = edition >= 10;
    const farLane = -earlyLane;
    const objects = [];
    const writer = courseWriter(0, objects, edition, presentationVersion, seed, pace);
    const tuned = pace === FIVE_PACE;
    const { put, line, roll, ten, weave, arc, express, wall, cart } = writer;
    const arrival = [2.24, 2.45];
    wall(earlyLane, tuned ? -11 : walled ? -6.8 : -3.25, firstExit, arrival).arrivalWall = true;
    wall(farLane, tuned ? -11 : walled ? -7.8 : -3.25, secondExit, arrival).arrivalWall = true;
    ten(0, 5.9);
    ten(earlyLane, firstExit + 2.9);
    put('hurdle', 0, firstHurdle, firstHurdle + .88, V8_HURDLE);
    arc(0, firstHurdle, firstHurdle + .88);
    ten(0, firstHurdle + 6.9);
    const wallFrom = (walled ? 41.7 : 45.2) + variant * 1.2;
    const wallTo = (walled ? 66.2 : 62.9) + variant * 1.75;
    if (edition >= 13 && advancedGear) {
      put('shoes', 0, shoesAt, shoesAt, SHOES);
      shoeRoof(writer, 0, farLane, wallFrom, wallTo, shoesAt);
    } else wall(farLane, wallFrom, wallTo, PLATFORM);
    if (variant === 0) {
      put('beam', earlyLane, secondHazard, secondHazard + .98, BEAM);
      roll(earlyLane, secondHazard, [secondHazard - 1.5, secondHazard, secondHazard + 1.8]);
    } else if (variant === 1) {
      put('hurdle', earlyLane, secondHazard, secondHazard + .88, V8_HURDLE);
      arc(earlyLane, secondHazard, secondHazard + .88);
    } else {
      express(earlyLane, 36.7, 16.5, 2.05);
    }
    // Take a side before the center wagon arrives, then choose the roof reward or the ground route.
    express(0, 64.2 + variant * 1.1, 21.5, 2.0);
    ten(earlyLane, 67.5 + variant);
    roofObjects(writer, 0, roof, 2.28, edition);
    ten(0, 102);
    const lateHurdle = 116.9 + variant * 1.4;
    put('hurdle', earlyLane, lateHurdle, lateHurdle + .96, V8_HURDLE);
    arc(earlyLane, lateHurdle, lateHurdle + .96);
    const sortingBeat = 133.4 + variant * 1.2;
    // Let the following fold appear beyond the beam before the first swipe.
    const sortingBeam = sortingBeat - (tuned ? 3.8 : 0);
    put('beam', 0, sortingBeam, sortingBeam + 1.05, BEAM);
    roll(0, sortingBeam, [sortingBeam - .95, sortingBeam + .45, sortingBeam + 2.2]);
    if (!tuned) ten(farLane, 141.4);
    wall(farLane, (walled ? 157.6 : 159.6) + variant + (tuned ? 8.8 : 0),
      (walled ? 177.4 : 173.4) + variant, PLATFORM);
    express(earlyLane, 158.1 + variant, 20.4, 1.93);
    const dispatchHurdle = 178.7 + variant;
    put('hurdle', 0, dispatchHurdle, dispatchHurdle + .96, V8_HURDLE);
    arc(0, dispatchHurdle, dispatchHurdle + .96);
    if (tuned) placeGroundFold(writer, 0, objects, sortingBeat + 3.8, sortingBeat + 5.3);
    else if (edition >= 13) weave(0, earlyLane, 147);
    else {
      line(0, [146.1, 148.7], false);
      line(earlyLane, [153.6, 156.2, 158.8], false);
      line(0, [164, 166.7]);
    }
    ten(farLane, 179.6 + variant);
    if (firstCart) {
      cart(firstCart.lane, firstCart.start);
      ten(firstCart.exitLane, 188.8);
    } else ten(0, 188.8);
    if (edition >= 13) {
      if (advancedGear) {
        const openingTypes = shuffled(seed, 0, 1093, ['board', 'magnet', 'multiplier']);
        const openings = [[earlyLane, 73.7 + .65 * variant], [0, 105.25 + .75 * variant], [0, 142.8 + .50 * variant]];
        for (const [index, type] of openingTypes.entries()) {
          const [lane, at] = openings[index];
          put(type, lane, at, at, gearDimensions[type]);
        }
      }
    } else {
      for (const { type, lane, at } of openingGear(seed, earlyLane)) {
        if (advancedGear || !ADVANCED_GEAR.has(type)) put(type, lane, at, at, gearDimensions[type]);
      }
    }
    return objects.map((item, id) => placeCourseObject(item, laneWidth, id, presentationVersion));
  }

  function loadingYield({ put, line, groundLine, arc }, side, hurdle) {
    // At top speed the first fruit must leave time to finish changing lanes into this section.
    groundLine(0, [3, 5.4, 7.8, 10.2, 12.6], 6.4);
    put('parked', -side, 17, 38.6, PLATFORM);
    put('board', side, 24.3, 24.3, BOARD);
    put('hurdle', 0, 28, 29.2, hurdle);
    arc(0, 28, 29.2);
    put('moving', side, 72, 95, TRAIN, 35);
    line(0, [39, 42.0], false);
    line(-side, [47, 49.5, 52.0], false);
    line(0, [56.8, 59.4]);
    groundLine(-side, [63.7, 66, 68.3, 70.6, 72.9]);
  }

  function springBend({ put, fruit, line, groundLine, arc }, side, start, hurdle, springMark = 25.1) {
    const speed = soloSpeed(start + springMark);
    line(0, [11, 13.7], false);
    line(side, [17, 19.5, 22], false);
    put('spring', side, springMark, springMark, SPRING);
    for (const time of [.24, .42, .61, .80, .99]) {
      fruit(side, springMark - .30 + time * speed, jumpFruitHeight(time, SPRING_JUMP_SPEED)).requiresGear = true;
    }
    line(0, [38.6, 41.2]);
    put('parked', -side, 48, 63, PLATFORM);
    put('hurdle', side, 52.8, 54.0, hurdle);
    arc(side, 52.8, 54.0);
    groundLine(0, [61, 63.4, 65.8, 68.2, 70.6]);
  }

  function flightOrchard({ put, fruit, groundLine }, side, start, flightMark = 8.5) {
    const speed = soloSpeed(start + flightMark);
    put('flight', side, flightMark, flightMark, FLIGHT);
    groundLine(-side, [11, 13.4, 15.8, 18.2, 20.6]);
    groundLine(0, [29, 31.4, 33.8, 36.2, 38.6]);
    for (const [lane, times] of [[side, [.95, 1.24]], [0, [1.82, 2.12, 2.42]], [-side, [3.0, 3.30, 3.60]]]) {
      for (const time of times) fruit(lane, flightMark - .30 + time * speed, 4.58).requiresGear = true;
    }
    // Leave the entire section open so any legal flight lane has the same landing clearance.
    groundLine(0, [64, 66.4, 68.8, 71.2, 73.6]);
  }

  function updateLegacyArcs(chunk) {
    const { start, objects } = chunk;
    const replaced = new Set();
    const adjusted = [];
    const writer = courseWriter(start, adjusted);
    for (const hurdle of objects.filter(item => item.type === 'hurdle')) {
      const oldArc = objects.filter(item => item.type === 'coin' && item.lane === hurdle.lane
        && (item.y === 1.72 || item.y === 2.20)
        && item.start >= hurdle.start - 2 && item.start <= hurdle.end + 1);
      if (oldArc.length !== 3) continue;
      for (const item of oldArc) replaced.add(item);
      writer.arc(hurdle.lane, hurdle.start - start, hurdle.end - start);
    }
    return { ...chunk, objects: [...objects.filter(item => !replaced.has(item)), ...adjusted] };
  }

  function tuneGroundAndArcs({ start, objects }, rulesVersion) {
    const tuned = [];
    const writer = courseWriter(start, tuned, rulesVersion);
    const hurdles = objects.filter(item => item.type === 'hurdle');
    for (const item of objects) {
      if (item.type === 'hurdle') {
        tuned.push({ ...item, height: LOW_HURDLE_HEIGHT });
        writer.arc(item.lane, item.start - start, item.end - start);
        continue;
      }
      if (item.type === 'coin' && item.y === COIN[2]) continue;
      if (item.type === 'coin' && (item.y === 1.72 || item.y === 2.20) && hurdles.some(hurdle =>
        item.lane === hurdle.lane && item.start >= hurdle.start - 2 && item.start <= hurdle.end + 1)) continue;
      tuned.push(item);
    }
    return tuned;
  }

  function tuneLegacyChunk(chunk, seed, index, rulesVersion) {
    const objects = tuneGroundAndArcs(chunk, rulesVersion);
    const { five, put } = courseWriter(chunk.start, objects, rulesVersion);
    const marks = chunk.name === 'orchard-breath' ? [5, 30, 55] : [9, 32, 56];
    for (const mark of marks) five(chunk.safeLane, mark);
    if (chunk.name === 'orchard-breath') {
      if (index === 9) {
        // A later optional pairing leaves several fruit beats between equips and precedes a track choice.
        put('magnet', 0, 46, 46, MAGNET);
        five((seed & 1) === 0 ? 1 : -1, 56.5);
      } else {
        // These recovery slots are at least four cycles apart. Keep one seeded equipment opportunity per slot.
        const slot = objects.findIndex(item => item.type === 'magnet' || item.type === 'shield');
        const roll = Math.imul(normalizeSeed(seed) ^ index, 0x9e3779b9) >>> 0;
        const type = roll % 17 < 8 ? 'magnet' : 'shield';
        const item = objects[slot];
        objects[slot] = object(type, item.lane, item.start, item.end, type === 'magnet' ? MAGNET : SHELL);
      }
    }
    return { ...chunk, objects };
  }

  const encounterThemes = {
    'station-dispatch-exit': 'dispatch',
    'sorting-fork': 'sorting', 'express-weighing': 'dispatch', 'orchard-dispatch': 'dispatch',
    'crate-slalom': 'sorting', 'loading-yield': 'loading', 'orchard-breath': 'orchard',
    'spring-bend': 'orchard', 'flight-orchard': 'orchard', 'shoe-siding': 'loading',
  };
  const encounterNames = ['loading-yield', 'sorting-fork', 'express-weighing', 'orchard-dispatch', 'crate-slalom'];
  const equipmentKinds = ['magnet', 'shield', 'board', 'spring', 'flight'];
  const modernEquipment = ['magnet', 'multiplier', 'board', 'shoes', 'flight'];

  function shuffled(seed, cycle, channel, items) {
    const order = items.slice();
    for (let index = order.length - 1; index > 0; index -= 1) {
      const other = seededWord(seed, cycle, channel + index * 19) % (index + 1);
      [order[index], order[other]] = [order[other], order[index]];
    }
    return order;
  }

  function chunkGear(seed, index, kinds = equipmentKinds) {
    // One opportunity in the first two of each three sections. The quiet section after either placement
    // leaves time between encounters while a seed can still vary position and kind on the first pass.
    const window = Math.floor(index / 3);
    if (index % 3 !== seededWord(seed, window, 293) % 2) return null;
    const order = shuffled(seed, Math.floor(window / kinds.length), 431, kinds);
    const type = order[window % order.length];
    const lane = seededWord(seed, index, 541) % 2 ? 1 : -1;
    const variation = seededWord(seed, index, 683) % 5;
    const offset = type === 'flight' ? 12.1 + variation * 1.15
      : type === 'spring' ? 23.2 + variation * 1.24 : 10.8 + variation * 1.35;
    return { type, lane, offset };
  }

  function describeV8Chunk(seed, index, rampWidth = 2.28) {
    const start = OPENING_LENGTH + index * CHUNK_LENGTH;
    const objects = [];
    const writer = courseWriter(start, objects, 8);
    const { put, five, fruit, arc, line } = writer;
    const slot = index % (encounterNames.length + 1);
    const order = shuffled(seed, Math.floor(index / (encounterNames.length + 1)), 853, encounterNames);
    const gear = chunkGear(seed, index);
    const side = seededWord(seed, index, 977) % 2 ? 1 : -1;
    const shift = .45 * (seededWord(seed, index, 1087) % 5 - 2);
    let name = order[slot] ?? 'orchard-breath';
    let safeLane = 0;
    const navigation = [];

    function lane(at, target) {
      navigation.push({ at: start + at, lane: target });
    }

    function hurdle(laneIndex, at) {
      put('hurdle', laneIndex, at, at + .88, V8_HURDLE);
      arc(laneIndex, at, at + .88);
      const apex = start + at + .44;
      return { at: apex - NORMAL_JUMP_APEX * soloSpeed(apex), action: 'jump' };
    }

    function beam(laneIndex, at) {
      put('beam', laneIndex, at, at + 1.08, BEAM);
      [at - 1.3, at, at + 1.7].forEach(mark => fruit(laneIndex, mark, .54));
      return { at: start + at - soloSpeed(start + at) * .35, action: 'slide' };
    }

    if (gear?.type === 'spring') {
      name = 'spring-bend';
      springBend(writer, gear.lane, start, V8_HURDLE, gear.offset);
      lane(8, 0);
    } else if (gear?.type === 'flight') {
      name = 'flight-orchard';
      flightOrchard(writer, gear.lane, start, gear.offset);
      put('parked', -gear.lane, 28.3 + shift, 43.8 + shift, PLATFORM);
      lane(8, 0);
    } else if (name === 'loading-yield') {
      lane(4, 0);
      five(0, 6.4);
      put('parked', -side, 17 + shift, 39 + shift, PLATFORM);
      navigation.push(hurdle(0, 27.6 + shift));
      put('moving', side, 70 + shift, 90.5 + shift, TRAIN, 34 + shift);
      line(0, [38.8, 41.5], false);
      line(-side, [46.2, 48.8, 51.4], false);
      line(0, [56.2, 58.8]);
      navigation.push(beam(0, 65.4 + shift));
      five(-side, 65.0);
    } else if (name === 'sorting-fork') {
      lane(4, 0);
      five(0, 6.4);
      put('ramp', -side, 18 + shift, 29.5 + shift, [rampWidth, PLATFORM[1]]);
      put('parked', -side, 29.5 + shift, 51.5 + shift, PLATFORM);
      [22.7, 26.7, 29.3].forEach((mark, rank) => fruit(-side, mark + shift, [1.62, 2.42, 3.0][rank]));
      [33, 35.7, 38.4, 41.1, 43.8].forEach(mark => fruit(-side, mark + shift, 3.06));
      navigation.push(beam(0, 34.5 + shift));
      put('parked', side, 44 + shift, 60.5 + shift, PLATFORM);
      five(0, 47.5);
      navigation.push(hurdle(0, 63.7 + shift));
    } else if (name === 'express-weighing') {
      safeLane = side;
      lane(7.5, side);
      lane(61.5 + shift, 0);
      five(side, 13);
      put('parked', -side, 18 + shift, 36 + shift, PLATFORM);
      put('moving', 0, 57 + shift, 77 + shift, TRAIN, 23 + shift);
      five(side, 33.4);
      hurdle(-side, 46 + shift);
      five(side, 50);
      put('parked', side, 66 + shift, 72 + shift, PLATFORM);
      five(0, 65.5);
    } else if (name === 'orchard-dispatch') {
      safeLane = side;
      lane(7.5, side);
      five(side, 14.0);
      beam(-side, 24.9 + shift);
      put('parked', 0, 32 + shift, 49.2 + shift, PLATFORM);
      navigation.push(hurdle(side, 38 + shift));
      lane(52 + shift, 0);
      beam(side, 59.7 + shift);
      five(0, 56.8);
    } else if (name === 'crate-slalom') {
      lane(7.5, 0);
      five(0, 11.4);
      navigation.push(hurdle(0, 25.7 + shift));
      put('parked', -side, 36.7 + shift, 54.5 + shift, PLATFORM);
      beam(side, 43.1 + shift);
      lane(48.4 + shift, side);
      put('moving', 0, 69 + shift, 88.5 + shift, TRAIN, 36 + shift);
      five(side, 52);
      five(-side, 65.3);
    } else {
      lane(7.5, 0);
      five(0, 11.4);
      five(0, 31.5);
      five(side, 53);
      const adjacent = [chunkGear(seed, index - 1)?.type, chunkGear(seed, index + 1)?.type];
      if (adjacent.some(type => type === 'flight' || type === 'spring')) {
        // Preserve the landing runway and keep two neighboring quiet encounters from becoming a long straight.
        navigation.push(hurdle(0, 47.2 + shift));
      }
    }

    if (gear && !['spring', 'flight'].includes(gear.type)) {
      put(gear.type, gear.lane, gear.offset, gear.offset, gearDimensions[gear.type]);
    }
    return { name, theme: encounterThemes[name], start, end: start + CHUNK_LENGTH, safeLane, navigation,
      ...(gear ? { gear: { ...gear, at: start + gear.offset } } : {}), objects };
  }

  function describeExpressCandidate(index, rampWidth, name, side, gear, shift, edition, previous,
    { openApron = false, presentationVersion, seed, pace }) {
    const start = OPENING_LENGTH + index * CHUNK_LENGTH;
    const end = start + CHUNK_LENGTH;
    const objects = [];
    const writer = courseWriter(start, objects, edition, presentationVersion, seed, pace);
    const { put, fruit, line, roll, ten, weave, arc, express, wall, cart, speedAt } = writer;
    const tuned = pace === FIVE_PACE;
    const stationObstacles = edition === 14 && presentationVersion === 17;
    const walled = edition >= 10;
    const scaled = edition >= 12;
    const navigation = [];
    let safeLane = 0;
    let flight = null;
    let shoeAccess = null;
    let passage;
    const groundDecisions = edition >= 13 && !openApron;
    const landingWindows = groundDecisions ? [previous?.flight, ...(previous?.splice.incomingFlights ?? [])].filter(Boolean) : [];

    function choose(at, lane) {
      navigation.push({ at: start + at, lane });
    }

    function hurdle(lane, at) {
      const hurdle = put('hurdle', lane, at, at + .88, V8_HURDLE);
      arc(lane, at, at + .88);
      if (!scaled) return { at: start + at + .44 - NORMAL_JUMP_APEX * speedAt(start + at), action: 'jump' };
      const apex = (hurdle.start + hurdle.end) / 2;
      return { at: apex - (stationObstacles ? V17_JUMP_APEX : V12_JUMP_APEX) * speedAt(apex), action: 'jump' };
    }

    function optionalHurdle(lane, at) {
      const front = start + at - TRACK_CLEARANCE;
      const back = front + (edition >= 14 ? V14_BARRIERS : PROPORTIONS).hurdle.length + 2 * TRACK_CLEARANCE;
      if (landingWindows.some(window => front < window.to + speedAt(window.to) * .70 && back > window.from)) return null;
      return hurdle(lane, at);
    }

    function beam(lane, at) {
      put('beam', lane, at, at + 1.08, BEAM);
      roll(lane, at, [at - 1.3, at, at + 1.7]);
      return { at: start + at - speedAt(start + at) * .35, action: 'slide' };
    }

    if (name === 'station-dispatch-exit') {
      // All three landing rails stay clear; the two branches only separate once
      // the preceding jetpack has descended and ground input is available.
      choose(4.5, 0);
      const band = start + 49;
      for (const [lane, at] of [[0,49],[0,51.5],[.5,54.5],[1,57.5],[1,60],[1,62.5],[1,65]]) {
        const item = fruit(lane, at);
        item.weaveBand = band;
        if (at === 65) item.lineEnd = true;
      }
      line(-1, [60, 63.2, 66.4]);
      wall(0, 66.7, 72.6, PLATFORM);
      safeLane = 1;
      choose(54.5 - speedAt(band) * SWITCH_SECONDS * .5, safeLane);
    } else if (tuned && name === 'loading-yield' && index >= 10 && index % 3 !== 2 && !landingWindows.length) {
      // The two parked wagons close both side lanes. The shorter wagon ends
      // first, opening a real escape rail before a third wagon blocks the middle.
      const near = 17.5 + shift;
      const reveal = 43.5 + shift;
      const middleNose = 64.5 + shift;
      choose(4.5, 0);
      wall(-side, near, 66 + shift, PLATFORM);
      wall(side, near, reveal, PLATFORM);
      wall(0, middleNose, 70.5 + shift, PLATFORM);
      ten(0, near + 7);
      const band = start + reveal + 2;
      const lanes = [0, 0, 0, side / 2, side, side];
      for (const [i, lane] of lanes.entries()) {
        const item = fruit(lane, band - start + i * 2.25);
        item.weaveBand = band;
        if (i === lanes.length - 1) item.lineEnd = true;
      }
      const crossingAt = band + 3 * 2.25 - SWITCH_SECONDS * .5 * speedAt(band);
      choose(crossingAt - start, side);
      passage = { entry: start + near, reveal: start + reveal, side, turn: crossingAt,
        nose: start + middleNose, fruitBand: band };
    } else if (name === 'loading-yield') {
      choose(4.5, 0);
      ten(0, 8);
      wall(-side, (tuned ? 17 : walled ? 16 : 21) + shift, (walled ? 58.6 : 56) + shift, PLATFORM);
      if (walled) wall(side, (tuned ? 17.5 : 10.8) + shift, (tuned ? 31 : 22.4) + shift, PLATFORM);
      navigation.push(hurdle(0, 30 + shift), beam(0, 52 + shift));
      express(side, 45 + shift, 21.5, 1.90);
      if (stationObstacles) {
        cart(0, 65 + shift);
        choose(61 + shift, -side);
        ten(-side, 63.8 + shift);
      } else ten(0, 55.4);
    } else if (name === 'sorting-fork') {
      choose(4.5, 0);
      ten(0, 7.2);
      // Give each roof roughly the same running room at the later speeds;
      // coupling gaps and the separate decision to jump remain in world units.
      const roofLength = tuned ? Math.max(PROPORTIONS.parked.length, speedAt(start) * .65) : PROPORTIONS.parked.length;
      roofObjects(writer, start, roofGeometry(-side, start, 14.8 + shift, 'sorting-roofs', edition, roofLength), rampWidth, edition);
      navigation.push(beam(0, 37 + shift), hurdle(0, 70 + shift));
      wall(side, (walled ? 16.8 : 22.8) + shift, 53.8 + shift, PLATFORM);
      ten(side, 56);
    } else if (name === 'express-weighing') {
      safeLane = side;
      choose(4.5, side);
      ten(side, 8);
      const outerNose = tuned ? Math.max(15.2, speedAt(start) * 1.18 + TRACK_CLEARANCE) : walled ? 15.2 : 18;
      wall(-side, outerNose + shift, (walled ? 46.2 : 40) + shift, PLATFORM);
      express(0, 12.2 + shift, 20, 1.91);
      navigation.push(beam(side, 44 + shift));
      if (walled) {
        choose(55 + shift, 0);
        wall(side, 61 + shift, 72.2 + shift, PLATFORM);
        navigation.push(hurdle(0, 68 + shift));
      } else navigation.push(hurdle(side, 65 + shift));
      ten(-side, 48);
    } else if (name === 'orchard-dispatch') {
      safeLane = side;
      choose(4.5, side);
      ten(side, 8);
      if (walled) {
        const outerNose = tuned ? Math.max(15.1, speedAt(start) * 1.18 + TRACK_CLEARANCE) : 15.1;
        wall(-side, outerNose + shift, 43.8 + shift, PLATFORM);
      }
      else beam(-side, 24.8 + shift);
      wall(0, (walled ? 25.2 : 30) + shift, 56.1 + shift, PLATFORM);
      navigation.push(hurdle(side, 35 + shift), beam(side, 61 + shift));
      ten(-side, 48);
    } else if (name === 'crate-slalom') {
      choose(4.5, 0);
      ten(0, 5.6);
      navigation.push(hurdle(0, 28.5 + shift));
      wall(-side, (tuned ? 17 : walled ? 23.2 : 33) + shift, 54.6 + shift, PLATFORM);
      if (tuned) wall(side, 17 + shift, 24 + shift, PLATFORM);
      if (stationObstacles) cart(side, 30 + shift);
      beam(side, 43 + shift);
      choose(48 + shift, side);
      express(0, 43.6 + shift, 26, 1.79);
      ten(side, 53.8);
    } else if (name === 'spring-bend') {
      choose(4.5, 0);
      ten(0, 8);
      const at = gear.offset + 5.7;
      gear = { ...gear, offset: at };
      put('spring', gear.lane, at, at, SPRING);
      for (const seconds of [.24, .42, .61, .80, .99]) {
        const mark = afterTime(start + at - .30, seconds);
        fruit(gear.lane, mark - start, jumpFruitHeight(seconds, SPRING_JUMP_SPEED)).requiresGear = true;
      }
      wall(-gear.lane, (walled ? 35 : 40) + shift, 61 + shift, PLATFORM);
      navigation.push(hurdle(0, 49 + shift));
      ten(gear.lane, 55.6);
    } else if (name === 'shoe-siding') {
      choose(4.5, 0);
      ten(0, 7.5);
      gear = { ...gear, lane: 0 };
      put('shoes', 0, gear.offset, gear.offset, SHOES);
      const carFront = gear.offset + 8.6 + speedAt(start + gear.offset) * .49;
      shoeAccess = shoeRoof(writer, start, side, carFront, carFront + 24, gear.offset);
      optionalHurdle(-side, 37 + shift);
      navigation.push(hurdle(0, 65.5 + shift));
      ten(-side, 53);
    } else if (name === 'flight-orchard') {
      choose(4.5, 0);
      ten(0, 8);
      navigation.push(hurdle(0, 31 + shift));
      const at = gear.offset + 28;
      gear = { ...gear, offset: at };
      const pickup = put('flight', gear.lane, at, at, FLIGHT);
      if (edition >= 14) {
        const liftFrom = pickup.start - .30;
        const flightLanes = [gear.lane, 0, -gear.lane, 0];
        for (let index = 0; index < 32; index++) {
          const mark = afterTime(liftFrom, .95 + index * (8.80 - .95) / 31, pace);
          const lanePosition = tuned ? FLIGHT_WEAVE[index] : flightLanes[Math.floor(index / 8)];
          const item = fruit(lanePosition, mark - start, V12_FLIGHT_HEIGHT + .73);
          Object.assign(item, { requiresGear: true, flightBand: pickup.start });
          if (index === 31) item.lineEnd = true;
        }
        pickup.flightSeconds = V14_BOOSTS.flightSeconds;
        flight = { from: afterTime(liftFrom, pickup.flightSeconds - 1, pace),
          to: afterTime(liftFrom, pickup.flightSeconds + .14, pace) };
      } else if (scaled) {
        const liftFrom = pickup.start - .30;
        const first = afterTime(liftFrom, .95);
        const spacing = 45 / 14;
        const flightLanes = [gear.lane, 0, -gear.lane, 0];
        for (let index = 0; index < 32; index++) {
          const mark = first + index * spacing;
          const item = fruit(flightLanes[Math.floor(index / 8)], mark - start, V12_FLIGHT_HEIGHT + .73);
          item.requiresGear = true;
          item.flightBand = pickup.start;
          if (index === 31) item.lineEnd = true;
        }
        const last = first + 31 * spacing;
        const descent = afterTime(last, .20);
        pickup.flightSeconds = travelTime(liftFrom, descent) + 1;
        flight = { from: descent, to: afterTime(descent, 1.14) };
      } else {
        for (const [lane, beats] of [[gear.lane, [.90, 1.12]], [0, [1.88, 2.09, 2.30]], [-gear.lane, [3.12, 3.34, 3.56]]]) {
          for (const seconds of beats) {
            const mark = afterTime(start + at - .30, seconds);
            fruit(lane, mark - start, 4.58).requiresGear = true;
          }
        }
        flight = { from: afterTime(start + at - .30, 4), to: afterTime(start + at - .30, 5.14) };
      }
      wall(-gear.lane, (walled ? 14.8 : 16) + shift, 34 + shift, PLATFORM);
      ten(0, 55.8);
      if (groundDecisions) {
        optionalHurdle(gear.lane, at + 17);
        optionalHurdle(-gear.lane, at + 25);
      }
    } else {
      choose(4.5, 0);
      ten(0, 11);
      if (!tuned && edition >= 13) weave(-side, 0, 36.5);
      else if (!tuned) {
        line(side, [39, 42], false);
        line(0, [46, 49, 52], false);
        line(-side, [58, 61]);
      }
      ten(side, tuned ? 10 : 54.4);
      if (groundDecisions) {
        optionalHurdle(side, (tuned ? 25 : 33) + shift);
        if (!optionalHurdle(-side, (tuned ? 21 : 26) + shift) && !tuned) optionalHurdle(-side, 64 + shift);
        const jump = optionalHurdle(0, (tuned ? 70.3 : 57.4) + shift);
        if (jump) navigation.push(jump);
      }
      if (tuned) {
        if (!openApron && !landingWindows.length) wall(-side, 16.8 + shift, 19.6 + shift, PLATFORM);
        // Finish the return-to-center row before the last hurdle's takeoff.
        const rowTravel = afterTime(start, FOLD_PATH.at(-1)[0], pace) - start;
        const first = Math.min(28.4, 62.5 - rowTravel);
        placeGroundFold(writer, start, objects, first, first + 1);
      }
    }

    if (gear && !['spring', 'flight', 'shoes'].includes(gear.type)) {
      if (edition >= 13) {
        const blockedLanes = reservations({ objects, start }, pace);
        const at = start + gear.offset;
        const lane = [gear.lane, 0, -gear.lane].find(rail => !blocked(blockedLanes, rail, at - 2.8, at + 4));
        gear = lane === undefined ? null : { ...gear, lane };
      }
    }
    if (gear && !['spring', 'flight', 'shoes'].includes(gear.type)) {
      if (walled && objects.some(item => item.trainWall && item.lane === gear.lane
        && item.start - 1 <= start + gear.offset && item.end + 1 >= start + gear.offset)) gear = { ...gear, lane: 0 };
      // The seeded lane is a branch, but keep the pickup ahead of its first large obstruction.
      put(gear.type, gear.lane, gear.offset, gear.offset, gearDimensions[gear.type]);
    }
    return {
      name, routeType: name, theme: encounterThemes[name], start, end, safeLane, navigation,
      flight, ...(passage ? { passage } : {}), ...(shoeAccess ? { shoeAccess } : {}),
      ...(gear ? { gear: { ...gear, at: start + gear.offset } } : {}), objects,
    };
  }

  function movingEncounter(item, coordinate, pace) {
    let low = item.launchAt;
    let high = coordinate;
    while (high - low > .015) {
      const middle = (low + high) / 2;
      const trainDistance = coordinate - item.approachSpeed * travelTime(item.launchAt, middle, pace);
      if (trainDistance > middle) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  function reservations(chunk, pace) {
    return chunk.objects.filter(item => OBSTACLES.has(item.type)).map(item => ({
      type: item.type, lane: item.lane,
      from: (item.type === 'moving' ? movingEncounter(item, item.start, pace) : item.start) - TRACK_CLEARANCE,
      to: (item.type === 'moving' ? movingEncounter(item, item.end, pace) : item.end) + TRACK_CLEARANCE,
    }));
  }

  const splicePoses = [
    { pose: 'run', recovery: 0 },
    { pose: 'air', recovery: .38 },
    { pose: 'slide', recovery: .43 },
    { pose: 'turn', recovery: .19 },
  ];

  function blocked(list, lane, from, to) {
    return list.some(window => lane === window.lane && from < window.to && to > window.from);
  }

  function crossing(a, b) {
    return [-1, 0, 1].filter(lane => lane >= Math.min(a, b) && lane <= Math.max(a, b));
  }

  function exitChoices(previous, boundary, speed, prior) {
    const commanded = previous?.navigation.findLast(action => action.lane !== undefined);
    const origin = commanded?.lane ?? 0;
    const available = [-1, 0, 1].flatMap(lane => {
      const transit = Math.abs(lane - origin) * (SWITCH_SECONDS + .022) * speed;
      const earliest = Math.max(boundary - 20, (commanded?.at ?? 0) + 1);
      for (let depart = earliest; depart + transit <= boundary - 1; depart += .5) {
        if (crossing(origin, lane).some(rail => blocked(prior, rail, depart, depart + transit))) continue;
        if (blocked(prior, lane, depart + transit, boundary)) continue;
        return [{ lane, depart }];
      }
      return [];
    });
    return { origin, available };
  }

  function selectTransition(previous, candidate, edition, pace) {
    const boundary = candidate.start;
    const speed = soloSpeed(boundary, pace);
    const prior = previous ? reservations(previous, pace) : [];
    const upcoming = reservations(candidate, pace);
    const { origin: exitLane, available } = exitChoices(previous, boundary, speed, prior);
    const entryLane = candidate.navigation[0].lane;
    const tuned = pace === FIVE_PACE;
    // Keep the time reserved for recovery and two swipes at full speed.
    // The obstacle windows below still determine whether the route is clear.
    const deadline = boundary + (tuned ? Math.max(14.2, speed * 1.18) : 14.2);
    const viable = [];
    const rejected = [];
    const occupied = prior.concat(upcoming);
    for (const { lane, depart } of available) {
      for (const { pose, recovery } of splicePoses) {
        const transit = (Math.abs(lane - entryLane) * (SWITCH_SECONDS + .022) + .25) * speed;
        let turnAt = boundary + Math.max(tuned ? .25 * speed : 4.5, recovery * speed);
        for (; turnAt + transit <= deadline; turnAt += .25) {
          // Wait for the previous train if necessary, but only while the current lane stays clear.
          if (blocked(occupied, lane, boundary, turnAt)) break;
          if (crossing(lane, entryLane).some(rail => blocked(occupied, rail, turnAt, turnAt + transit))) continue;
          viable.push({ lane, pose, depart, turnAt, ready: turnAt + transit });
          break;
        }
        if (viable.at(-1)?.lane !== lane || viable.at(-1)?.pose !== pose) rejected.push({ lane, pose });
      }
    }
    const air = previous?.flight;
    const incomingFlights = edition >= 12
      ? [air, ...(previous?.splice.incomingFlights ?? [])].filter(item => item && item.to + speed * .70 > boundary)
      : air && air.to > boundary ? [air] : [];
    const overlapsFlight = incomingFlights.some(item => upcoming.some(window =>
      window.from < item.to + speed * .70 && window.to > Math.max(item.from, boundary)));
    const exits = exitChoices(candidate, candidate.end, soloSpeed(candidate.end, pace), upcoming);
    const reason = overlapsFlight ? 'flight-rejoin' : available.length < 2 ? 'single-exit'
      : exits.available.length < 2 || !exits.available.some(exit => exit.lane === exits.origin) ? 'dead-end'
      : rejected.length || !available.some(exit => exit.lane === exitLane) ? 'occupied-lane-or-recovery' : null;
    return { reason, viable, rejected, exits: exits.available, exitLane, entryLane, flight: air, speed,
      ...(edition >= 12 ? { incomingFlights } : {}),
      continuedTrains: prior.filter(window => window.type === 'moving' && window.to > boundary) };
  }

  const expressCache = new Map();

  function describeExpressChunk(seed, index, rampWidth = 2.28, edition, presentationVersion, pace, itinerary) {
    const key = `${normalizeSeed(seed)}:${rampWidth}:${edition}:${presentationVersion ?? ''}:${pace.start}:${itinerary ? 'station' : 'random'}`;
    let chunks = expressCache.get(key);
    if (!chunks) {
      if (expressCache.size >= 12) expressCache.delete(expressCache.keys().next().value);
      chunks = [];
      expressCache.set(key, chunks);
    }
    while (chunks.length <= index) {
      const current = chunks.length;
      const previous = chunks[current - 1];
      const gear = chunkGear(seed, current, edition >= 13 ? modernEquipment : equipmentKinds);
      const order = shuffled(seed, Math.floor(current / 6), 1459, encounterNames);
      const slot = current % 6;
      const side = seededWord(seed, current, 1571) % 2 ? 1 : -1;
      const shift = .40 * (seededWord(seed, current, 1601) % 5 - 2);
      const rotated = order.slice(slot).concat(order.slice(0, slot));
      const favored = itinerary ? [itinerary[current]] : gear?.type === 'spring' ? ['spring-bend'] : gear?.type === 'flight' ? ['flight-orchard']
        : gear?.type === 'shoes' ? ['shoe-siding']
        : slot === 5 ? ['orchard-breath', ...rotated] : [...rotated, 'orchard-breath'];
      const rejected = [];
      let chosen;
      for (const name of favored) {
        const candidate = describeExpressCandidate(current, rampWidth, name, side, gear, shift, edition, previous,
          { presentationVersion, seed, pace });
        const transition = selectTransition(previous, candidate, edition, pace);
        if (!transition.reason && (name !== previous?.name || favored.length === 1)) {
          chosen = { ...candidate, splice: { ...transition, rejectedCandidates: rejected } };
          break;
        }
        rejected.push({ routeType: name, reason: transition.reason ?? 'same-pattern', exits: transition.rejected });
      }
      // The widened apron accepts a descending player. Its entrance can follow the most
      // accessible rail, since there is no forced action and no obstruction on this section.
      if (!chosen) {
        const candidate = describeExpressCandidate(current, rampWidth, 'orchard-breath', side, null, shift, edition, previous,
          { openApron: true, presentationVersion, seed, pace });
        const anchor = previous?.navigation.findLast(action => action.lane !== undefined)?.lane ?? 0;
        candidate.navigation[0].lane = anchor;
        candidate.safeLane = anchor;
        const transition = selectTransition(previous, candidate, edition, pace);
        chosen = { ...candidate, splice: { ...transition, rejectedCandidates: rejected, recovery: true } };
      }
      const referenceEntry = chosen.splice.viable.find(entry => entry.lane === chosen.splice.exitLane && entry.pose === 'run');
      if (referenceEntry) chosen.navigation[0].at = referenceEntry.turnAt;
      chunks.push(chosen);
    }
    return chunks[index];
  }

  function describeChunk(seed, index, rampWidth, { rulesVersion = 6, presentationVersion, courseTuning } = {}) {
    if (rulesVersion === 8) return describeV8Chunk(seed, index, rampWidth);
    if ([9, 10, 12, 13, 14].includes(rulesVersion)) return describeExpressChunk(seed, index, rampWidth, rulesVersion, presentationVersion,
      selectedPace(rulesVersion, presentationVersion, courseTuning));
    const start = OPENING_LENGTH + index * CHUNK_LENGTH;
    const objects = [];
    const writer = courseWriter(start, objects, rulesVersion);
    const hurdle = rulesVersion === 7 ? [HURDLE[0], LOW_HURDLE_HEIGHT] : HURDLE;
    const side = (normalizeSeed(seed) ^ index) & 1 ? 1 : -1;
    const cycle = Math.floor(index / 5);
    const featureSlot = index % 5 === 4;
    let name;
    if (index === 0 || (featureSlot && cycle % 4 === 3)) {
      springBend(writer, side, start, hurdle);
      name = 'spring-bend';
    } else if (index === 2 || (featureSlot && cycle % 4 === 2)) {
      flightOrchard(writer, -side, start);
      name = 'flight-orchard';
    } else if (featureSlot && cycle % 4 === 0) {
      loadingYield(writer, index === 4 ? -1 : side, hurdle);
      const apex = start + 28.6;
      const apexTime = rulesVersion === 7 ? NORMAL_JUMP_APEX : .42;
      return { name: 'loading-yield', start, end: start + CHUNK_LENGTH, safeLane: 0,
        safeJump: apex - apexTime * soloSpeed(apex), objects };
    } else {
      const chunk = base.describeChunk(seed, index, rampWidth);
      return rulesVersion === 7 ? tuneLegacyChunk(chunk, seed, index, rulesVersion) : updateLegacyArcs(chunk);
    }
    return { name, start, end: start + CHUNK_LENGTH, safeLane: 0, objects };
  }

  function stream({ seed, laneWidth, approachSpeed, firstId, rampWidth, advancedGear = true, rulesVersion = 6,
    presentationVersion, courseTuning, courseMode }) {
    const lookAhead = courseMode==='market-thirty' ? 410 : [10, 12, 13, 14].includes(rulesVersion) ? WALL_LOOK_AHEAD : LOOK_AHEAD;
    let index = 0;
    let nextId = firstId;
    const fixedStation = courseMode === STATION_SAMPLE.name;
    const market = courseMode === 'market-thirty' ? marketThirtySectionAt : courseMode === 'market-five' ? marketSectionAt : null;
    let nextStart = courseMode==='market-thirty' ? marketWorldAt(100) : market ? MARKET_SPAN : fixedStation ? STATION_INTRO_END : OPENING_LENGTH;

    function advance(objects, contacts, distance, dt) {
      while (nextStart <= distance + lookAhead && (!fixedStation || nextStart < STATION_FINISH)) {
        const chunk = market ? market(seed,nextStart) : fixedStation ? stationSectionAt(nextStart, rampWidth)
          : describeChunk(seed, index++, rampWidth, { rulesVersion, presentationVersion, courseTuning });
        nextStart = chunk.end;
        for (const item of chunk.objects) {
          if (!advancedGear && (item.requiresGear
            || (rulesVersion >= 13 ? modernEquipment.includes(item.type) : ADVANCED_GEAR.has(item.type)))) continue;
          const { requiresGear, ...placed } = item;
          objects.push(placeCourseObject(placed, laneWidth, nextId++, presentationVersion));
        }
      }
      for (let offset = objects.length - 1; offset >= 0; offset--) {
        const item = objects[offset];
        if (item.type === 'moving' && (item.launchAt === undefined || distance >= item.launchAt)) {
          if (rulesVersion >= 14) {
            item.previousStart = item.start;
            item.previousEnd = item.end;
          }
          const travel = (item.approachSpeed ?? approachSpeed) * dt;
          item.start -= travel;
          item.end -= travel;
        }
        if (item.end >= distance - KEEP_BEHIND) continue;
        contacts.delete(item.id);
        objects.splice(offset, 1);
      }
    }

    return { advance };
  }

  const MARKET_SPAN = 100;
  const marketKinds = ['market-corridor','market-fork','market-split-level','market-roof-relay'];
  const marketThemes = ['siding','dispatch','loading','sorting','clearing'];
  const marketEquipment = [['shoes',SHOES],['magnet',MAGNET],['board',BOARD],['flight',FLIGHT],['multiplier',MULTIPLIER]];

  function marketOrder(seed, cycle) {
    const first = cycle === 0 ? [0,1,2,3] : shuffled(seed,cycle,761,[0,1,2,3]);
    const later=shuffled(seed,cycle,763,[0,1,2,3,cycle%4,(cycle+1)%4]);
    // Keep the same route from following itself across the two draws.
    if (first[3]===later[0]) {
      const i=later.findIndex(kind=>kind!==later[0]);
      [later[0],later[i]]=[later[i],later[0]];
    }
    return first.concat(later,4);
  }

  function marketSectionAt(seed,distance) {
    const index=Math.max(0,Math.floor(distance/MARKET_SPAN));
    const slot=index%11, cycle=Math.floor(index/11), order=marketOrder(seed,cycle);
    const kind=order[slot], start=index*MARKET_SPAN, end=start+MARKET_SPAN;
    const objects=[], writer=courseWriter(start,objects,14,17,seed,FIVE_PACE);
    const {put,fruit}=writer;
    const roof=PROPORTIONS.parked.height;
    const speed=at=>soloSpeed(start+at,FIVE_PACE);
    const wall=(lane,from,to)=>Object.assign(put('parked',lane,from,to,[2.44,4.30]),{trainWall:true,marketSeal:true});
    const deck=(lane,from,to,number)=>Object.assign(put('parked',lane,from,to,[2.442,roof]),
      {roofChain:'relay-'+index,roofWagon:number,roofBand:start+from});
    function ramp(lane,from,to,descending=false) {
      return Object.assign(put('ramp',lane,from,to,[2.48,roof]),{roofRamp:true,roofChain:'relay-'+index,descending});
    }
    function straight(lane,first,count=6,y=COIN[2]) {
      const spacing=.24*speed(first);
      for(let i=0;i<count;i++) Object.assign(fruit(lane,first+i*spacing,y),{
        [y>roof?'roofBand':'groundBand']:start+first,lineEnd:i===count-1});
    }
    function jump(lane,at) {
      const h=put('hurdle',lane,at,at+.4,V8_HURDLE);
      writer.arc(lane,at,h.end-start);
    }
    function duck(lane,at) {
      put('beam',lane,at,at+.52,BEAM);
      const gap=.20*speed(at);
      writer.roll(lane,at,[at-gap,at,at+gap]);
    }
    // At a seam any previous exit can move two lanes before the next wall. In
    // the relay the ramp only starts rising once a runner from the far lane can reach it.
    let gearLane=0,gearAt=88;
    if(kind===0) {
      for(const side of [-1,1])wall(side,index===0?0:12,98);
      straight(0,9);jump(0,33);duck(0,72);
      straight(0,76,4);
    } else if(kind===1) {
      for(const side of [-1,1])wall(side,93,99);
      if((cycle+order.slice(0,slot).filter(k=>k===1).length)%2===0) {
        wall(0,32,70);
      } else {
        const launch=21, at=48, runnerSpeed=speed(at);
        const trainSpeed=FIVE_PACE.trainStart+(FIVE_PACE.trainLimit-FIVE_PACE.trainStart)
          *(runnerSpeed-FIVE_PACE.start)/(FIVE_PACE.limit-FIVE_PACE.start);
        const nose=at+trainSpeed*(at-launch)/runnerSpeed;
        Object.assign(put('moving',0,nose,nose+10,[PROPORTIONS.moving.width,PROPORTIONS.moving.height],launch),
          {approachSpeed:trainSpeed,readDistance:nose-launch});
      }
      for(const side of [-1,1]){
        fruit(side/2,21);
        straight(side,26,4);
      }
      jump(-1,49);duck(1,57);
      straight(0,86,4);
      gearLane=1; gearAt=70;
    } else if(kind===2) {
      wall(1,12,98);
      ramp(-1,18,33);deck(-1,33,75,1).descentExit=true;ramp(-1,75,88,true);
      for(const f of [.22,.53,.82])fruit(-1,18+15*f,COIN[2]+roof*f);
      straight(-1,38,4,roof+.60);straight(-1,57,4,roof+.60);
      straight(0,23,5);duck(0,49);straight(0,61,5);
      gearAt=76;
    } else if(kind===3) {
      wall(-1,12,59);wall(0,12,42);
      ramp(1,8,21);deck(1,21,35,1);
      // Fit the gap to the actual unboosted jump at this speed; the drawing's
      // eight-unit blank cannot be jumped from a normal low-speed run.
      const gap=Math.min(7,speed(35)*.48);
      deck(1,35+gap,65,2);deck(0,44,80,3);deck(-1,62,90,4).descentExit=true;
      wall(1,69,98);wall(0,80,98);ramp(-1,90,100,true);
      straight(1,22,3,roof+.60);straight(1,46,3,roof+.60);
      fruit(.5,56.5,roof+.60);fruit(0,63,roof+.60);
      fruit(-.5,70.4,roof+.60);straight(-1,77,4,roof+.60);
    } else {
      // Each lane remains independent: its complete flat lines and jump arc
      // can be followed without ever switching lanes, from either outside lane.
      for(const lane of [-1,0,1]){
        straight(lane,7);
        if(lane===[0,-1,1][cycle%3]) writer.arc(lane,48,48.4);
        else straight(lane,41);
        straight(lane,72);
      }
    }
    if(kind<3) {
      const eligible=order.slice(0,slot).filter(k=>k<3).length;
      const gearIndex=eligible<5?eligible:[0,1,2,4][seededWord(seed,index,941)%4];
      const [type,size]=marketEquipment[gearIndex];
      if(type==='flight'){
        // Move the pickup within this same reward bay if a ten-second flight would
        // expire during a mandatory swipe or jump. Keep the advertised duration.
        const ranges=[[76,97],[62,86],[60,96]];
        const decisions=[[33,72],[18,49,57,85],[10,49],[8,35,55,69,90],[]];
        const [lo,hi]=ranges[kind], nominal=gearAt;
        const candidates=Array.from({length:hi-lo+1},(_,i)=>lo+i)
          .sort((a,b)=>Math.abs(a-nominal)-Math.abs(b-nominal));
        function landingMargin(at) {
          const land=afterTime(start+at,V14_BOOSTS.flightSeconds,FIVE_PACE);
          const local=land-start, shift=Math.floor(local/MARKET_SPAN);
          const next=order[(slot+shift)%11], relative=local-MARKET_SPAN*shift;
          const required=decisions[next].map(mark=>mark-relative);
          return Math.min(...required.map(delta=>delta>=0?delta/soloSpeed(land,FIVE_PACE)-1.18:-delta/soloSpeed(land,FIVE_PACE)-.16));
        }
        gearAt=candidates.find(at=>landingMargin(at)>=0)
          ?? candidates.reduce((best,at)=>landingMargin(at)>landingMargin(best)?at:best);
      }
      const pickup=put(type,gearLane,gearAt,gearAt+.55,size);
      if(type==='flight'){
        pickup.flightSeconds=V14_BOOSTS.flightSeconds;
        // This equipment is scheduled early in the ten ordinary sections; its
        // complete air line and descent finish before the pure-fruit interval.
        for(let i=0;i<32;i++){
          const ratio=i/31, time=.92+ratio*7.55;
          const lane=ratio<.5 ? gearLane+(-1-gearLane)*Math.sin(Math.PI*ratio)**2
            : -1+(1+gearLane)*Math.sin(Math.PI*(ratio-.5))**2;
          const at=afterTime(pickup.start,time,FIVE_PACE)-start;
          Object.assign(fruit(lane,at,V12_FLIGHT_HEIGHT+.58),{flightBand:pickup.start,requiresGear:true,lineEnd:i===31});
        }
      }
    }
    return {index,kind,start,end,name:marketKinds[kind]??'market-rest',theme:marketThemes[kind],objects};
  }

  const thirty = marketThirty?.make({
    writerAt: (start, objects, seed) => courseWriter(start,objects,14,17,seed,FIVE_PACE),
    shuffled, speed: d => soloSpeed(d,FIVE_PACE), time: (a,b) => travelTime(a,b,FIVE_PACE),
    after: (a,t) => afterTime(a,t,FIVE_PACE),
    gearSizes: {shoes: SHOES, magnet: MAGNET, board: BOARD, flight: FLIGHT, multiplier: MULTIPLIER},
  });
  // Card coordinates preserve the approved decision rhythm. Map their elapsed
  // time onto physical metres so a faster player still has time for the same inputs.
  const MARKET_START_SPEED=10, MARKET_TOP_SPEED=45, MARKET_SPEED_INCREMENT=.1, MARKET_STEP_SECONDS=2;
  const MARKET_SPEED_STEPS=Math.round((MARKET_TOP_SPEED-MARKET_START_SPEED)/MARKET_SPEED_INCREMENT);
  function marketStepDistance(step){
    // Distance through n complete plateaus is the sum of an arithmetic series.
    return MARKET_STEP_SECONDS*step*(MARKET_START_SPEED+(step-1)*MARKET_SPEED_INCREMENT/2);
  }
  function marketStepAt(distance){
    const v=MARKET_START_SPEED-MARKET_SPEED_INCREMENT/2;
    const x=Math.max(0,distance)/MARKET_STEP_SECONDS;
    const steps=(2*x)/(Math.sqrt(v*v+2*MARKET_SPEED_INCREMENT*x)+v);
    return Math.min(MARKET_SPEED_STEPS,Math.floor(steps+1e-9));
  }
  function marketPlateauSpeed(step){
    return (Math.round(MARKET_START_SPEED*10)+step*Math.round(MARKET_SPEED_INCREMENT*10))/10;
  }
  function marketSpeedAt(distance,tick) {
    const step=Number.isInteger(tick)?Math.min(MARKET_SPEED_STEPS,Math.floor(tick*STEP/MARKET_STEP_SECONDS)):marketStepAt(distance);
    return marketPlateauSpeed(step);
  }
  function marketElapsedAt(distance) {
    const step=marketStepAt(distance);
    return MARKET_STEP_SECONDS*step+(distance-marketStepDistance(step))/marketPlateauSpeed(step);
  }
  function marketWorldAt(designDistance) {
    const seconds=travelTime(0,designDistance,FIVE_PACE);
    const step=Math.min(MARKET_SPEED_STEPS,Math.floor(seconds/MARKET_STEP_SECONDS));
    return marketStepDistance(step)+(seconds-MARKET_STEP_SECONDS*step)*marketPlateauSpeed(step);
  }
  const marketSections=new Map();
  // The first verified low-speed street and roof lines measured 4.26 m and
  // 3.46 m per fruit. Keep those spatial pitches even when decision windows stretch.
  const MARKET_STRAIGHT_PITCH={ground:4.25,roof:3.45};
  function placeMarketStraightLines(objects,rest){
    const lines=new Map();
    for(const fruit of objects){
      if(!fruit.straightClass)continue;
      const key=fruit.lane+':'+(fruit.groundBand??fruit.weaveBand??fruit.roofBand);
      if(!lines.has(key))lines.set(key,[]);
      lines.get(key).push(fruit);
    }
    for(const row of lines.values()){
      let center=(row[0].start+row.at(-1).start)/2;
      const pitch=MARKET_STRAIGHT_PITCH[row[0].straightClass];
      const window=row[0].rowWindow, half=pitch*(row.length-1)/2;
      if(window?.afterDrop!=null){
        const edge=marketWorldAt(window.afterDrop);
        center=Math.max(center,edge+.46*marketSpeedAt(edge)+half);
      }
      if(window?.afterJump!=null){
        const mark=marketWorldAt(window.afterJump);
        center=Math.max(center,mark+.37*marketSpeedAt(mark)+half);
      }
      if(window?.beforeJump!=null){
        const mark=marketWorldAt(window.beforeJump);
        center=Math.min(center,mark-.37*marketSpeedAt(mark)-half);
      }
      for(let i=0;i<row.length;i++){
        const fruit=row[i], z=center+(i-(row.length-1)/2)*pitch;
        fruit.start=fruit.end=z;
        // A row may straddle a ramp lip or run along an oncoming roof. Re-seat
        // each fruit at its new position using the same roof as the player's feet.
        let floor=0;
        for(const support of objects){
          if(support.lane!==fruit.lane||support.trainWall)continue;
          if(support.type==='moving'){
            if(support.roofChain && z>=support.meetStart && z<=support.meetEnd)floor=support.height;
          }else if(z>=support.start&&z<=support.end){
            if(support.type==='parked')floor=Math.max(floor,support.y+support.height);
            if(support.type==='ramp'){
              const t=(z-support.start)/(support.end-support.start);
              floor=Math.max(floor,support.height*(support.descending?1-t:t));
            }
          }
        }
        fruit.y=floor+(rest?.86:.75);
      }
    }
  }
  function marketThirtySectionByIndex(seed,index) {
    const key=seed+':'+index;
    if(marketSections.has(key))return marketSections.get(key);
    const original=thirty.describe(seed,index*100), start=marketWorldAt(original.start);
    const mapped=original.objects.map(item=>{
      const placed={...item,start:marketWorldAt(item.start),end:marketWorldAt(item.end)};
      for(const tag of ['groundBand','arcBand','roofBand','rollBand','rampBand','flightBand','weaveBand']){
        if(item[tag]!==undefined)placed[tag]=marketWorldAt(item[tag]);
      }
      if(item.type==='hurdle'||item.type==='beam'||modernEquipment.includes(item.type))
        placed.end=placed.start+(item.end-item.start);
      if(item.type==='moving'){
        const trigger=marketWorldAt(item.launchAt), entrance=marketWorldAt(item.meetStart), exit=marketWorldAt(item.meetEnd);
        // Keep the previous car's own speed at this design encounter. Only
        // the player uses the new staircase and the new world-distance scale.
        const v24RunnerSpeed=Math.min(45,15+.24*travelTime(0,item.meetStart,FIVE_PACE));
        placed.approachSpeed=item.roofChain ? Math.min(20,v24RunnerSpeed*.47) : Math.min(20,12+(v24RunnerSpeed-15)*8/30);
        placed.start=entrance+placed.approachSpeed*(marketElapsedAt(entrance)-marketElapsedAt(trigger));
        placed.end=exit+placed.approachSpeed*(marketElapsedAt(exit)-marketElapsedAt(trigger));
        placed.launchAt=trigger;
        placed.speedReferenceAt=entrance;
        placed.readDistance=placed.start-trigger;
        placed.meetStart=entrance;placed.meetEnd=exit;
      }
      return placed;
    });
    const beats=original.beats.map(mark=>marketWorldAt(original.start+mark)-start);
    const fitted=marketThirty.fitMarketVehicles({...original,start,end:marketWorldAt(original.end),beats,objects:mapped},
      marketSpeedAt,marketElapsedAt);
    const objects=fitted.objects;
    placeMarketStraightLines(objects,original.isRest);
    // Ramps are straight world geometry; distance warping can shift their
    // interpolated height by a few millimetres. Seat props on the rendered ramp.
    for(const item of objects){
      if(item.trackFloor===undefined)continue;
      const slope=objects.find(o=>o.type==='ramp'&&o.lane===item.lane&&o.start<=item.start&&o.end>=item.start);
      let floor=0;
      if(slope){
        const fraction=(item.start-slope.start)/(slope.end-slope.start);
        floor=slope.height*(slope.descending?1-fraction:fraction);
      }else if(item.trackFloor>0){
        const deck=objects.find(o=>!o.trainWall&&o.lane===item.lane&&(
          o.type==='parked'&&o.start<=item.start&&o.end>=item.start ||
          o.type==='moving'&&o.roofChain&&o.meetStart<=item.start&&o.meetEnd>=item.start));
        if(deck)floor=deck.y+deck.height;
      }
      item.y+=floor-item.trackFloor;
      item.trackFloor=floor;
    }
    const section={...original,start,end:marketWorldAt(original.end),objects,rideTransfers:fitted.rideTransfers,
      designBeats:original.designBeats??original.beats,beats:original.beats.map(mark=>marketWorldAt(original.start+mark)-start)};
    if(marketSections.size>=120)marketSections.delete(marketSections.keys().next().value);
    marketSections.set(key,section);
    return section;
  }
  function marketThirtySectionAt(seed,distance) {
    const design=afterTime(0,marketElapsedAt(Math.max(0,distance)),FIVE_PACE);
    return marketThirtySectionByIndex(seed,Math.floor((design+1e-8)/100));
  }

  function forSeed(seed, { edition = 8, presentationVersion, courseTuning, courseMode } = {}) {
    const express = [9, 10, 12, 13, 14].includes(edition);
    const groupedFruit = edition === 14 && [15, 16, 17].includes(presentationVersion) ? presentationVersion : undefined;
    const pace = selectedPace(edition, groupedFruit, courseTuning);
    const tuned = pace === FIVE_PACE;
    return {
      normalJumpSpeed, normalizeSeed, boardProtectionSeconds: 30, allowStoredBoardWithShield: true,
      ...(courseMode === STATION_SAMPLE.name ? { finishDistance: STATION_SAMPLE.end } : {}),
      ...(express ? { trainWarningDistance: edition >= 10 ? WALL_WARNING_DISTANCE : EXPRESS_WARNING_DISTANCE } : {}),
      ...([12, 13, 14].includes(edition) ? { rulesVersion: edition, normalJumpSpeed: V12_JUMP_SPEED, normalJumpGravity: V12_GRAVITY,
        flightHeight: V12_FLIGHT_HEIGHT } : {}),
      ...(edition >= 13 ? { superShoes: SUPER_SHOES, allowStoredBoardWithShield: false } : {}),
      ...(edition === 14 ? { superShoes: { ...SUPER_SHOES, duration: V14_BOOSTS.shoesSeconds },
        magnetSeconds: V14_BOOSTS.magnetSeconds, multiplierSeconds: V14_BOOSTS.multiplierSeconds,
        boardProtectionSeconds: V14_BOOSTS.boardSeconds } : {}),
      ...(groupedFruit === 17 ? { normalJumpSpeed: V17_JUMP_SPEED } : {}),
      ...(groupedFruit ? { presentationVersion: groupedFruit } : {}),
      ...(tuned ? { courseTuning: FIVE_COURSE, runSpeed: courseMode==='market-thirty' ? marketSpeedAt : distance => soloSpeed(distance, pace),
        powerupDurations: { magnet: V14_BOOSTS.magnetSeconds, flight: V14_BOOSTS.flightSeconds,
          shoes: V14_BOOSTS.shoesSeconds, multiplier: V14_BOOSTS.multiplierSeconds, board: V14_BOOSTS.boardSeconds } } : {}),
      opening: (laneWidth, { advancedGear = true } = {}) => {
        if (courseMode === 'market-five' || courseMode === 'market-thirty') return describeOpening(seed,{courseMode}).objects
          .filter(item=>advancedGear || !item.requiresGear && !modernEquipment.includes(item.type))
          .map((item,id)=>placeCourseObject(item,laneWidth,id,17));
        if (courseMode === STATION_SAMPLE.name) return stationIntro.objects
          .filter(item => advancedGear || item.type !== 'magnet')
          .map((item, id) => placeCourseObject(item, laneWidth, id, 17));
        return express ? openingExpress(seed, laneWidth, advancedGear, edition, groupedFruit, pace) : openingV8(seed, laneWidth, advancedGear);
      },
      stream: options => stream({ ...options, seed, rulesVersion: express ? edition : 8, presentationVersion: groupedFruit,
        courseTuning: tuned ? FIVE_COURSE : undefined, courseMode }),
    };
  }

  return { opening, OPENING_LENGTH, CHUNK_LENGTH, STATION_ODOMETER_SCALE, describeChunk, describeOpening, stationSectionAt, marketSectionAt, marketThirtySectionAt, marketThirtySectionByIndex, marketWorldAt,
    forSeed, normalizeSeed, normalJumpSpeed, stream };
});
