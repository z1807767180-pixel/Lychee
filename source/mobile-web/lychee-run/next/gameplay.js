(function (root, factory) {
  'use strict';

  if (typeof module === 'object' && module.exports) module.exports = factory(require('./endless-course.js'));
  else root.LycheeV4Gameplay = factory(root.LycheeV4Course);
})(typeof window === 'object' ? window : globalThis, function (endlessCourse) {
  'use strict';

  const LANE = 2.5;
  const STEP = 1 / 120;
  const START_SPEED = 6.3;
  const ENDLESS_SPEED_LIMIT = 12.2;
  const SWITCH_TIME = 0.19;
  const MIN_RETURN_TIME = 0.075;
  const SLIDE_TIME = 0.78;
  const GRAVITY = 22;
  const JUMP_SPEED = 9.4;
  const JUMP_BUFFER = 0.12;
  const LANDING_SETTLE = 0.05;
  const COYOTE_TIME = 0.07;
  const PLAYER_RADIUS = 0.32;
  const PLAYER_DEPTH = 0.22;
  const RUN_HEIGHT = 1.54;
  const SLIDE_HEIGHT = 0.60;
  const STUMBLE_TIME = 0.34;
  const EDGE_OFFSET = 0.22;
  const EDGE_OUT_TIME = 0.08;
  const EDGE_RETURN_TIME = 0.16;
  const APPROACH_SPEED = 6.1;
  const ROOF_EDGE = .06;
  const RULES_VERSION = 4;
  const OPENING_CHASE_SECONDS = 3.6;
  const CHASE_SECONDS = 5.5;
  const MAGNET_SECONDS = 7;
  const PULL_TICKS = 38;
  const SHOE_PULL_TICKS = 18;
  const MULTIPLIER_SECONDS = 10;
  const PROTECTOR_SECONDS = 12;
  const SPRING_SPEED = 14;
  const FLIGHT_SECONDS = 5;
  const FLIGHT_HEIGHT = 3.85;
  const FLIGHT_PACK_TOP = .82;
  const FLIGHT_RISE = .64;
  const FLIGHT_DESCENT = 1;
  const HARVEST_WINDOW = 0.62;
  const HARVEST_COINS = 4;
  const HARVEST_POINTS = 80;
  const STATION_WARNING_DISTANCE = 44;
  const STATION_RAMP_WIDTH = 2.28;
  const STATION_RAMP_STEP = 0.27;
  const STATION_GRAZE_INSET = 0.19;
  const CHASE_STRIKE_LIMIT = 2;
  const reasons = {
    hurdle: '碰到了低栏',
    beam: '碰到了悬梁',
    ramp: '碰到了装货坡',
    parked: '碰到了停放货厢',
    moving: '碰到了迎面货车',
    cart: '碰到了装货推车'
  };

  const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(value, maximum));
  const timeLeft = (value, dt) => value > dt + 1e-9 ? value - dt : 0;
  const isTrain = object => object.type === 'parked' || object.type === 'moving';
  const lerp = (from, to, time) => from + (to - from) * time;
  const smooth = value => value * value * (3 - 2 * value);
  const topAt = (object, distance) => object.y + (object.type === 'ramp'
    ? object.height * clamp((object.descending ? object.end-distance : distance-object.start) / (object.end-object.start), 0, 1)
    : object.height);

  function create(options = {}) {
    const onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
    const powerups = options.powerups === true;
    const course = powerups && options.course ? options.course : endlessCourse;
    const soloSpeed = course.runSpeed ?? (distance => Math.min(START_SPEED + distance * .006, ENDLESS_SPEED_LIMIT));
    const advancedGear = powerups && options.advancedGear !== false;
    const stationRules = course.rulesVersion;
    const rulesVersion = powerups ? [12, 13, 14].includes(stationRules) ? stationRules : options.rulesVersion === 7 ? 7 : 6 : RULES_VERSION;
    const modernGear = rulesVersion >= 13;
    const trainRoofs = rulesVersion >= 14;
    const presentationVersion = options.presentationVersion ?? course.presentationVersion;
    const adaptiveFruit = rulesVersion === 14 && presentationVersion === 15;
    const stationObstacles = rulesVersion === 14 && presentationVersion === 17;
    const corridorCourse = stationObstacles && course.courseTuning === 'five-course';
    const marketControls = corridorCourse && options.runnerRelease >= 25;
    const edgeSwipe = stationObstacles && options.edgeSwipe === true;
    const shoeFruit = rulesVersion === 14 && (presentationVersion === 16 || stationObstacles);
    const groupedFruit = adaptiveFruit || shoeFruit;
    const normalJumpSpeed = rulesVersion >= 7 ? course.normalJumpSpeed ?? JUMP_SPEED : JUMP_SPEED;
    const normalGravity = course.normalJumpGravity ?? GRAVITY;
    const shoesSettings = modernGear ? course.superShoes : null;
    const shoesJumpSpeed = shoesSettings ? Math.sqrt(2 * normalGravity * shoesSettings.height) : normalJumpSpeed;
    const flightHeight = course.flightHeight ?? FLIGHT_HEIGHT;
    const trainWarningDistance = course.trainWarningDistance ?? STATION_WARNING_DISTANCE;
    const boardProtectionSeconds = course.boardProtectionSeconds ?? PROTECTOR_SECONDS;
    const magnetSeconds = course.magnetSeconds ?? MAGNET_SECONDS;
    const multiplierSeconds = course.multiplierSeconds ?? MULTIPLIER_SECONDS;
    const allowStoredBoardWithShield = advancedGear && course.allowStoredBoardWithShield === true;
    const seed = course.normalizeSeed(options.seed);
    let state, elapsedRemainder, targetLane, switchFrom, switchProgress;
    let switchDuration, turnCueDirection, nextLane;
    let edgeRecoil;
    let verticalSpeed, airborne, ground, coyote, jumpBuffer, landingHold, slide, nextSlide, stumble, supportHeight;
    let contacts, route;
    let lastCoinTime, jumpSpeed, takeoffHeight, flightDuration;
    let pendingPulls;
    let jumpOrigin;

    function reset(phase) {
      const objects = course.opening(LANE, { advancedGear, rulesVersion });
      state = {
        phase, mode: course.finishDistance ? 'station-sample' : 'endless', seed, rulesVersion, goal: course.finishDistance ?? null,
        tick: 0, elapsed: 0, distance: 0, speed: soloSpeed(0), score: 0, coins: 0,
        coinStreak: 0, harvestBonus: 0,
        scoreBreakdown: { distance: 0, coins: 0, harvest: 0 },
        shield: false, protectorOwned: false, protectorRemaining: 0, magnetRemaining: 0,
        reason: '', reasonCode: '', chaseStrikes: 0, chaseRemaining: 0, openingChaseRemaining: OPENING_CHASE_SECONDS,
        trainWarningDistance, trainThreat: null,
        player: { x: 0, y: 0, action: 'run', progress: 0, lean: 0, turnCue: 0, lane: 0, surface: 'ground' },
        objects
      };
      if (powerups) Object.assign(state, {
        protectionType: null, springActive: false,
        flightRemaining: 0, flightElapsed: 0,
      });
      if (modernGear) {
        Object.assign(state, { shoesRemaining: 0, shoesJumping: false, multiplierRemaining: 0 });
        state.scoreBreakdown.multiplier = 0;
      }
      if (groupedFruit) state.presentationVersion = presentationVersion;
      if (marketControls) state.player.slideSequence = 0;
      if (course.courseTuning) {
        state.courseTuning = course.courseTuning;
        state.powerupDurations = course.powerupDurations;
      }
      elapsedRemainder = 0;
      lastCoinTime = -Infinity;
      targetLane = switchFrom = 0;
      switchProgress = 1;
      switchDuration = SWITCH_TIME;
      turnCueDirection = 0;
      edgeRecoil = null;
      nextLane = null;
      nextSlide = false;
      verticalSpeed = airborne = coyote = jumpBuffer = landingHold = slide = stumble = 0;
      jumpSpeed = normalJumpSpeed;
      takeoffHeight = supportHeight = 0;
      flightDuration = FLIGHT_SECONDS;
      pendingPulls = [];
      jumpOrigin = null;
      ground = true;
      contacts = new Set();
      route = course.stream({ seed, laneWidth: LANE, approachSpeed: APPROACH_SPEED,
        firstId: objects.length, rampWidth: STATION_RAMP_WIDTH, advancedGear, rulesVersion });
      route.advance(objects, contacts, 0, 0);
    }

    function emit(type, object, extra = {}) {
      const { player, distance, tick, chaseStrikes, reasonCode } = state;
      const message = { type, x: player.x, y: player.y, z: distance, tick, ...extra };
      if (type === 'bump' || type === 'shieldUsed' || type === 'crash') message.chaseStrikes = chaseStrikes;
      if (type === 'crash') message.reasonCode = reasonCode;
      if (object) {
        message.objectType = object.type;
        message.objectId = object.id;
        if (object.trackFloor !== undefined) message.trackFloor = object.trackFloor;
        if (stationObstacles && object.variant) message.objectVariant = object.variant;
        if (type === 'pickup' || type === 'pullStart' || type === 'protectorReady' || type === 'magnet'
          || powerups && ['protectorOn', 'spring', 'flight', 'shoesOn', 'multiplierOn'].includes(type)) {
          message.x = object.x;
          message.y = object.y;
          message.z = object.start;
        }
      }
      onEvent(message);
    }

    function changeLane(lane, respondToInput = false) {
      const player = state.player;
      const leavingEdge = respondToInput && edgeRecoil !== null;
      const remaining = lane * LANE - player.x;
      const direction = Math.sign(remaining);
      const previousDirection = Math.sign(targetLane * LANE - player.x);
      const reversing = respondToInput && switchProgress < 1
        && direction !== 0 && direction === -previousDirection;

      edgeRecoil = null;
      nextLane = null;
      targetLane = lane;
      player.lane = lane;
      switchFrom = player.x;
      switchProgress = 0;
      switchDuration = reversing
        ? clamp(SWITCH_TIME * Math.sqrt(Math.abs(remaining) / LANE), MIN_RETURN_TIME, SWITCH_TIME)
        : SWITCH_TIME;
      turnCueDirection = reversing || leavingEdge ? direction : 0;
      player.turnCue = turnCueDirection;
      if (reversing || leavingEdge) player.lean = direction * .36;
    }

    function startJump(speed = normalJumpSpeed, pickup) {
      if (modernGear) {
        state.shoesJumping = !pickup && state.shoesRemaining > 0;
        if (state.shoesJumping) speed = shoesJumpSpeed;
      }
      if (adaptiveFruit) jumpOrigin = { distance: state.distance, boosted: state.shoesJumping };
      ground = false;
      jumpSpeed = verticalSpeed = speed;
      coyote = airborne = jumpBuffer = landingHold = slide = 0;
      nextSlide = false;
      state.player.surface = 'air';
      state.player.action = 'jump';
      state.player.progress = 0;
      if (pickup) {
        state.springActive = true;
        emit('spring', pickup);
      } else emit('jump', undefined, modernGear ? { shoesBoosted: state.shoesJumping } : undefined);
    }

    function startProtection(type, pickup) {
      if (type !== 'shield' || !allowStoredBoardWithShield) state.protectorOwned = false;
      state.shield = true;
      state.protectorRemaining = type === 'board' ? boardProtectionSeconds : PROTECTOR_SECONDS;
      if (powerups) {
        state.protectionType = type;
        emit('protectorOn', pickup, { protectionType: type });
      } else emit('protectorOn');
    }

    function clearProtection() {
      const type = state.protectionType;
      state.shield = false;
      state.protectorRemaining = 0;
      if (powerups) state.protectionType = state.protectorOwned ? 'board' : null;
      return type;
    }

    function startFlight(pickup) {
      if (adaptiveFruit) jumpOrigin = null;
      takeoffHeight = state.player.y;
      flightDuration = pickup.flightSeconds ?? FLIGHT_SECONDS;
      state.flightRemaining = flightDuration;
      state.flightElapsed = 0;
      ground = false;
      verticalSpeed = airborne = coyote = jumpBuffer = landingHold = slide = 0;
      nextSlide = false;
      state.player.surface = 'air';
      emit('flight', pickup);
    }

    function startSlide() {
      slide = SLIDE_TIME;
      nextSlide = false;
      jumpBuffer = 0;
      if (!ground) verticalSpeed = Math.min(verticalSpeed, corridorCourse ? -10.5 : -8.5);
      state.player.action = 'slide';
      state.player.progress = 0;
      if (marketControls) state.player.slideSequence++;
      emit('slide');
    }

    function command(action) {
      if (state.phase !== 'running') return false;
      if (action === 'left' || action === 'right') {
        const direction = action === 'left' ? -1 : 1;
        const next = clamp(targetLane + direction, -1, 1);
        if (next === targetLane) {
          if (!edgeSwipe || edgeRecoil || switchProgress < 1 || stumble > 0 || state.flightRemaining > 0) return false;
          resolveImpact(undefined, true, () => {
            edgeRecoil = { direction, elapsed: 0 };
            startStumble();
          }, { edgeSide: direction });
          return true;
        }
        if (marketControls && switchProgress < 1 && direction === Math.sign(targetLane * LANE - switchFrom)) {
          if (nextLane !== null) return false;
          nextLane = next;
          return true;
        }
        changeLane(next, true);
        emit('switch');
        return true;
      }
      if (action === 'activate-protector') {
        if (!state.protectorOwned || state.shield) return false;
        startProtection(powerups ? 'board' : 'shield');
        return true;
      }
      if (state.flightRemaining > 0) return false;
      if (action === 'jump') {
        if ((ground || coyote > 0) && landingHold === 0) startJump();
        else jumpBuffer = corridorCourse ? .14 : JUMP_BUFFER;
        return true;
      }
      if (action === 'slide') {
        if (slide <= 0) startSlide();
        else if (marketControls && !nextSlide) {
          nextSlide = true;
          jumpBuffer = 0;
        } else return false;
        return true;
      }
      return false;
    }

    function horizontal(dt) {
      const player = state.player;
      const startX = player.x;
      if (edgeRecoil) {
        const { direction } = edgeRecoil;
        const time = edgeRecoil.elapsed += dt;
        const back = clamp((time - EDGE_OUT_TIME) / EDGE_RETURN_TIME, 0, 1);
        const amount = time < EDGE_OUT_TIME ? smooth(time / EDGE_OUT_TIME) : 1 - smooth(back);
        player.x = direction * (LANE + EDGE_OFFSET * amount);
        player.turnCue = direction * amount;
        if (back >= 1) edgeRecoil = null;
      } else {
        switchProgress = Math.min(1, switchProgress + dt / switchDuration);
        const eased = smooth(switchProgress)
          + (corridorCourse ? .28 * switchProgress * (1 - switchProgress) ** 2 : 0);
        player.x = switchFrom + (targetLane * LANE - switchFrom) * eased;
        player.turnCue = turnCueDirection * (1 - eased);
      }
      const intendedLean = clamp((player.x - startX) / (dt * LANE / SWITCH_TIME), -1, 1);
      player.lean += (intendedLean - player.lean) * Math.min(1, dt * 18);
    }

    function support() {
      const { player, distance, objects } = state;
      let height = 0, surface = 'ground';
      for (const object of objects) {
        if (object.type !== 'ramp' && (trainRoofs ? !ground || !isTrain(object) : object.type !== 'parked')) continue;
        if (distance < object.start - (trainRoofs && isTrain(object) ? ROOF_EDGE : 0) || distance > object.end) continue;
        // A sidestep still has a supporting foot on the old deck until the
        // player's full footprint clears its side. Nose and tail bounds stay exact.
        const steppingAcross = corridorCourse && ground && switchProgress < 1
          && (player.surface === 'moving' || player.surface === 'parked' || player.surface === 'ramp');
        const edgeAllowance = object.type === 'ramp' ? .12 : steppingAcross ? PLAYER_RADIUS : trainRoofs ? 0 : .05;
        if (Math.abs(player.x - object.x) > object.width / 2 + edgeAllowance) continue;
        const top = topAt(object, distance);
        // Allow landing on the low ramp lip without granting a step up the face of a wagon.
        const connectedCrest = marketControls && player.surface === 'ramp' && object.roofWagon
          && distance >= object.start && distance <= object.start + STATION_RAMP_STEP * 2
          && objects.some(r => r.roofRamp && !r.descending && Math.abs(r.end-object.start)<.01
            && Math.abs(r.x-player.x)<=r.width/2 && Math.abs(topAt(r,r.end)-top)<.01);
        const reach = ground ? (object.type === 'ramp' || connectedCrest ? STATION_RAMP_STEP : 0.13) : 0.015;
        if (top >= height && top <= player.y + reach) {
          height = top;
          surface = object.type;
        }
      }
      return { height, surface };
    }

    function roofLanding(previous) {
      const { player, distance, objects } = state;
      if (player.y >= previous.y) return null;
      let best = null;
      for (const object of objects) {
        const ramp = corridorCourse && object.type === 'ramp';
        if (!ramp && !isTrain(object)) continue;
        const height = topAt(object, distance);
        const gapBefore = previous.y - topAt(object, previous.distance);
        const gapAfter = player.y - height;
        if (gapAfter > 0 || gapBefore < 0 || !corridorCourse && gapBefore === 0
          || gapAfter >= gapBefore || best && height <= best.height) continue;
        const time = gapBefore / (gapBefore - gapAfter);
        const x = lerp(previous.x, player.x, time);
        if (Math.abs(x - object.x) > object.width / 2) continue;
        const z = lerp(previous.distance, distance, time);
        const start = lerp(object.previousStart ?? object.start, object.start, time);
        const end = lerp(object.previousEnd ?? object.end, object.end, time);
        if (z < start - (ramp ? 0 : ROOF_EDGE) || z > end) continue;
        if (distance > object.end) {
          // Contact occurred on this tile; the centre has already advanced
          // onto the adjacent level tile in the same physics step.
          const neighbour = marketControls && object.type === 'parked' && object.roofWagon
            && objects.find(o => o !== object && o.type === 'parked' && o.roofWagon
              && Math.abs(o.start-object.end)<.01 && o.start<=distance && distance<=o.end
              && Math.abs(o.x-player.x)<=o.width/2 && Math.abs(topAt(o,distance)-height)<.01);
          if (neighbour) best={height,surface:neighbour.type,object:neighbour};
          continue;
        }
        best = { height, surface: object.type, object };
      }
      return best;
    }

    function vertical(dt, previous) {
      const player = state.player;
      let below = support();
      // The train ramp descends 3.15 over 7.2. At top speed a single
      // supported step drops .164, so a universal .12 cliff threshold would
      // launch the feet off a connected descending ramp and into the wagon edge.
      const rampStepDown = marketControls && below.surface === 'ramp'
        && previous && (previous.surface === 'parked' || previous.surface === 'ramp');
      if (ground && player.y - below.height < (rampStepDown ? STATION_RAMP_STEP : .12)) {
        player.y = below.height;
        supportHeight = below.height;
        player.surface = below.surface;
        return;
      }
      if (ground) coyote = COYOTE_TIME;
      ground = false;
      player.surface = 'air';
      airborne += dt;
      verticalSpeed -= (state.springActive ? GRAVITY : normalGravity) * dt;
      player.y += verticalSpeed * dt;
      if (trainRoofs) below = roofLanding(previous) ?? below;
      if (player.y > below.height || verticalSpeed > 0) return;
      player.y = below.height;
      supportHeight = below.height;
      player.surface = below.surface;
      ground = true;
      verticalSpeed = airborne = coyote = 0;
      if (state.springActive) {
        state.springActive = false;
        emit('springLand');
      } else emit('land', below.object, modernGear ? { shoesBoosted: state.shoesJumping } : undefined);
      if (modernGear) state.shoesJumping = false;
      if (adaptiveFruit) jumpOrigin = null;
      if (marketControls) {
        landingHold = LANDING_SETTLE;
        if (jumpBuffer > 0) jumpBuffer = Math.max(jumpBuffer, LANDING_SETTLE + STEP);
      } else if (jumpBuffer > 0) startJump();
    }

    function fly(dt, previousPlayer) {
      const previous = state.flightRemaining;
      state.flightRemaining = timeLeft(previous, dt);
      state.flightElapsed = flightDuration - state.flightRemaining;
      const smooth = progress => {
        const t = clamp(progress, 0, 1);
        return t * t * (3 - 2 * t);
      };
      const landing = smooth(state.flightRemaining / FLIGHT_DESCENT);
      const rising = smooth(state.flightElapsed / FLIGHT_RISE);
      state.player.y = (takeoffHeight + (flightHeight - takeoffHeight) * rising) * landing;
      if (previous > FLIGHT_DESCENT && state.flightRemaining <= FLIGHT_DESCENT) emit('flightDescent');
      const roof = trainRoofs && state.flightRemaining <= FLIGHT_DESCENT ? roofLanding(previousPlayer) : null;
      if (roof || state.flightRemaining === 0) {
        const below = roof ?? support();
        state.flightRemaining = 0;
        state.player.y = below.height;
        supportHeight = below.height;
        state.player.surface = below.surface;
        ground = true;
        emit('flightLand', below.object);
      }
    }

    function vehicleBlocksPull(vehicles, coin, chestY) {
      if (!marketControls) return vehicles.some(vehicle => [.25, .5, .75, 1].some(fraction => {
        const x = state.player.x + (coin.x - state.player.x) * fraction;
        const z = state.distance + (coin.start - state.distance) * fraction;
        const y = chestY + (coin.y - chestY) * fraction;
        return Math.abs(x - vehicle.x) < vehicle.width / 2 && vehicle.start <= z && z <= vehicle.end
          && vehicle.y <= y && y < vehicle.y + vehicle.height;
      }));
      // Clip the whole path against each vehicle, including a thin corner
      // that the former fixed checkpoints could jump over.
      const {player, distance} = state;
      return vehicles.some(vehicle => {
        let enter = 0, exit = 1;
        const half = vehicle.width / 2;
        const bounds = [
          [player.x, coin.x, vehicle.x - half, vehicle.x + half],
          [chestY, coin.y, vehicle.y, vehicle.y + vehicle.height],
          [distance, coin.start, vehicle.start, vehicle.end]
        ];
        for (const [from, to, min, max] of bounds) {
          const delta = to - from;
          if (Math.abs(delta) < 1e-9) {
            if (from <= min || from >= max) return false;
            continue;
          }
          const a = (min - from) / delta, b = (max - from) / delta;
          enter = Math.max(enter, Math.min(a, b));
          exit = Math.min(exit, Math.max(a, b));
          if (exit <= enter) return false;
        }
        return true;
      });
    }

    function takeFruit(object, attracted, pullSource) {
      state.coins++;
      state.coinStreak = state.elapsed - lastCoinTime <= HARVEST_WINDOW ? state.coinStreak + 1 : 1;
      lastCoinTime = state.elapsed;
      const group = groupedFruit && object.fruitGroup ? { fruitGroup: object.fruitGroup } : undefined;
      const source = shoeFruit && pullSource ? { pullSource } : undefined;
      emit('pickup', object, { attracted, ...group, ...source });
      if (powerups && object.lineEnd) emit('lineDone', object, group);
      if (state.coinStreak % HARVEST_COINS === 0) {
        state.harvestBonus += HARVEST_POINTS;
        emit('harvest', object, { points: HARVEST_POINTS, streak: state.coinStreak });
      }
    }

    function startPull(object, pullSource) {
      const travel = pullSource === 'shoes' ? SHOE_PULL_TICKS : PULL_TICKS;
      const arriveTick = state.tick + travel;
      const pending = { object, arriveTick, pullSource };
      const later = shoeFruit ? pendingPulls.findIndex(queued => queued.arriveTick > arriveTick) : -1;
      if (later < 0) pendingPulls.push(pending);
      else pendingPulls.splice(later, 0, pending);
      const source = shoeFruit ? { pullSource, fruitGroup: object.fruitGroup } : undefined;
      emit('pullStart', object, { attracted: true, duration: travel * STEP, arriveTick, ...source });
    }

    function updateFruitArcs() {
      const { distance, objects, shoesRemaining, speed } = state;
      for (const item of objects) {
        const alternative = item.arcAlternatives;
        if (!alternative || item.arcLocked) continue;
        // Keep the chosen fruit line through landing even if the timed shoes expire mid-jump.
        const actualJump = jumpOrigin && jumpOrigin.distance >= alternative.lead - .55
          && jumpOrigin.distance <= item.arcBand + .15;
        const untilReachable = Math.max(0, (alternative.lead - .30 - distance) / speed);
        const boosted = actualJump ? jumpOrigin.boosted : shoesRemaining > untilReachable;
        item.arcLocked = Boolean(actualJump || distance > item.arcBand + .15);
        const mode = boosted ? 'shoes' : 'normal';
        if (item.arcMode === mode) continue;
        const point = alternative[mode];
        item.start = item.end = point.start;
        item.y = point.y;
        item.arcMode = mode;
      }
    }

    function collect(previousDistance) {
      const { player, distance, objects } = state;
      // The flying fruit has already left the active world. Expiry of the fan
      // cannot take away a fruit already locked in this queue.
      while (pendingPulls.length && pendingPulls[0].arriveTick <= state.tick) {
        const { object, pullSource } = pendingPulls.shift();
        takeFruit(object, true, pullSource);
      }
      const reachCenter = player.y + (slide > 0 ? 0.34 : 0.73);
      const verticalReach = slide > 0 ? 0.53 : 0.80;
      const highJump = shoeFruit && state.shoesJumping && !ground && state.flightRemaining <= 0;
      const nearbyVehicles = highJump || state.magnetRemaining > 0 ? objects.filter(object =>
        (isTrain(object) || stationObstacles && object.type === 'cart') && object.start <= distance + 1.25
        && object.end >= previousDistance - 0.30) : [];
      let shoeLocked = false;
      for (let index = 0; index < objects.length;) {
        const object = objects[index];
        const coin = object.type === 'coin';
        const protection = !modernGear && object.type === 'shield' || advancedGear && object.type === 'board';
        const launch = advancedGear && (!modernGear && object.type === 'spring' || object.type === 'flight');
        const timed = modernGear && advancedGear && (Boolean(shoesSettings) && object.type === 'shoes' || object.type === 'multiplier');
        const power = protection || launch || timed || (!modernGear || advancedGear) && object.type === 'magnet';
        if (!coin && !power) { index++; continue; }
        const magnet = coin && state.magnetRemaining > 0;
        const dx = Math.abs(player.x - object.x);
        const dy = Math.abs(reachCenter - object.y);
        const lead = object.start - distance;
        const direct = lead <= 0.30 && previousDistance <= object.end + 0.30
          && dx <= PLAYER_RADIUS + object.width / 2 && dy <= verticalReach;
        const below = player.y - object.y;
        const underfoot = marketControls && !ground && state.flightRemaining <= 0 && below >= 0
          && object.y >= supportHeight && object.y - supportHeight <= 1.15;
        const shoePull = !direct && !shoeLocked && coin && highJump && lead <= .85 && previousDistance <= object.end + .24
          && dx <= .65 && Math.round(player.x / LANE) === Math.round(object.x / LANE) && below >= .12 && below <= 4.4
          && !vehicleBlocksPull(nearbyVehicles, object, player.y);
        const pullSource = shoePull ? 'shoes' : !direct && magnet && lead <= 1.25 && previousDistance <= object.end + 0.30
          && dx <= 2.90 && (dy <= 1.36 || underfoot)
          && !vehicleBlocksPull(nearbyVehicles, object, reachCenter) ? 'magnet' : null;
        let protectionBlocked = protection && (state.protectorOwned || state.shield);
        if (protection && allowStoredBoardWithShield) {
          protectionBlocked = object.type === 'board'
            ? state.protectorOwned || state.shield && state.protectionType === 'board'
            : state.shield;
        }
        // On a jump, accept a brushed pack only while the sole is within its visible top.
        const reachesFlightPack = marketControls && object.type === 'flight' && state.flightRemaining <= 0
          && player.y <= (object.trackFloor ?? object.y - .94) + FLIGHT_PACK_TOP;
        if ((!direct && !pullSource) || protectionBlocked || launch && !ground && !reachesFlightPack) {
          index++;
          continue;
        }
        objects.splice(index, 1);
        if (coin) {
          if (shoePull) shoeLocked = true;
          if (rulesVersion >= 12 && pullSource) startPull(object, pullSource);
          else takeFruit(object, Boolean(pullSource));
        } else if (object.type === 'shoes') {
          state.shoesRemaining = shoesSettings.duration;
          emit('shoesOn', object, { duration: shoesSettings.duration });
        } else if (object.type === 'multiplier') {
          state.multiplierRemaining = multiplierSeconds;
          emit('multiplierOn', object, { duration: multiplierSeconds });
        } else if (object.type === 'magnet') {
          state.magnetRemaining = magnetSeconds;
          emit('magnet', object);
        } else if (object.type === 'spring') startJump(SPRING_SPEED, object);
        else if (object.type === 'flight') startFlight(object);
        else if (powerups && object.type === 'shield') startProtection('shield', object);
        else {
          state.protectorOwned = true;
          if (powerups) {
            if (!state.shield) state.protectionType = 'board';
            emit('protectorReady', object, { protectionType: 'board' });
          } else emit('protectorReady', object);
        }
      }
    }

    function deflect(object) {
      const side = state.player.x < object.x ? -1 : 1;
      const objectLane = Math.round(object.x / LANE);
      const safeLane = objectLane === 0 ? side : 0;
      changeLane(safeLane);
      startStumble();
    }

    function startStumble() {
      slide = 0;
      nextSlide = false;
      stumble = STUMBLE_TIME;
    }

    function crash(object, caught = false, extra) {
      state.phase = 'failed';
      state.reason = caught ? '被果运站巡站员抓住了' : reasons[object.type];
      state.reasonCode = caught ? 'caught' : 'impact';
      state.player.action = 'crash';
      state.player.progress = 1;
      if (pendingPulls.length) {
        const objectIds = pendingPulls.map(entry => entry.object.id);
        pendingPulls.length = 0;
        emit('pullCancel', undefined, { objectIds });
      }
      emit('crash', object, extra);
    }

    function resolveImpact(object, graze, recoil, extra) {
      if (state.shield) {
        const protectionType = clearProtection();
        recoil();
        emit('shieldUsed', object, powerups ? { ...extra, protectionType } : extra);
        return;
      }
      if (!graze || ++state.chaseStrikes >= CHASE_STRIKE_LIMIT) {
        crash(object, graze, extra);
        return;
      }
      state.chaseRemaining = CHASE_SECONDS;
      state.openingChaseRemaining = 0;
      recoil();
      emit('bump', object, extra);
    }

    function collide(previousDistance, previous) {
      if (state.flightRemaining > 0) return;
      const { player, distance, objects } = state;
      for (const object of objects) {
        if (!reasons[object.type] || object.type === 'cart' && !stationObstacles || contacts.has(object.id)) continue;
        const stationHurdle = object.type === 'hurdle';
        const depth = stationHurdle ? 0.12 : PLAYER_DEPTH;
        // On ascent the shoes can clear the near painted rim. Test the solid
        // bar just inside that rim, without extending the jump over its back.
        const depthStart = stationHurdle && corridorCourse && verticalSpeed > 0
          ? -Math.min(.14, (object.end - object.start) / 2) : depth;
        if (distance + depthStart <= object.start || previousDistance - depth >= object.end) continue;
        const sideDistance = Math.abs(player.x - object.x);
        if (sideDistance >= object.width / 2 + PLAYER_RADIUS) continue;
        const top = topAt(object, distance);
        const playerTop = player.y + (slide > 0 ? SLIDE_HEIGHT : RUN_HEIGHT);
        // The back half of a shoe still overlaps the previous deck while the leading
        // foot is already following its connected down-ramp.
        if (object.descentExit && distance >= object.end && player.surface === 'ramp' && ground) continue;
        if (rulesVersion >= 12 && object.roofWagon === 1 && player.surface === 'ramp'
          && distance < object.start && top - player.y <= STATION_RAMP_STEP) continue;
        if (corridorCourse && object.roofWagon === 1 && distance < object.start && player.y + STATION_RAMP_STEP >= top
          && objects.some(ramp => ramp.roofRamp && Math.abs(ramp.end - object.start) < .01
            && Math.abs(ramp.x - player.x) <= ramp.width / 2 && player.y >= topAt(ramp, distance) - .055)) continue;
        const footClearance = stationHurdle && rulesVersion < 7 ? 0.105 : 0.055;
        const postEdge = object.postWidth ? object.width / 2 - object.postWidth : Infinity;
        const hitsPost = sideDistance + PLAYER_RADIUS > postEdge;
        let foot = player.y;
        if (trainRoofs && isTrain(object) && player.y > previous.y) {
          const gapBefore = (object.previousStart ?? object.start) - previousDistance - depth;
          const gapAfter = object.start - distance - depth;
          if (gapBefore > 0 && gapAfter <= 0) {
            // The feet have already followed a connected ramp onto this deck.
            // Sweeping a shoe backwards through the nose treats that supported
            // step as a mid-air jump and can reject the level seam at high speed.
            if (marketControls && ground && previous.surface === 'ramp' && object.roofWagon
              && object.type === 'parked' && player.surface === 'parked' && Math.abs(player.y - top) < .01
              && objects.some(ramp => ramp.roofRamp && !ramp.descending && Math.abs(ramp.end - object.start) < .01
                && previousDistance >= ramp.start && previousDistance <= ramp.end
                && Math.abs(previous.x - ramp.x) <= ramp.width / 2
                && Math.abs(previous.y - topAt(ramp, previousDistance)) < .02)) continue;
            const impactTime = gapBefore / (gapBefore - gapAfter);
            const impactX = lerp(previous.x, player.x, impactTime);
            if (Math.abs(impactX - object.x) < object.width / 2 + PLAYER_RADIUS) foot = lerp(previous.y, player.y, impactTime);
          }
        }
        if (foot >= top - footClearance || !hitsPost && playerTop <= object.y + 0.035) continue;
        if (object.type === 'ramp' && top <= STATION_RAMP_STEP && player.lane === Math.round(object.x / LANE)) continue;

        contacts.add(object.id);
        const graze = sideDistance > object.width / 2 - STATION_GRAZE_INSET || hitsPost && sideDistance < postEdge;
        // Do not count the same stumble as a second scrape against the next rail-side object.
        if (graze && stumble > 0) continue;
        resolveImpact(object, graze, () => deflect(object));
        if (state.phase !== 'running') return;
      }
    }

    function pose() {
      const player = state.player;
      if (state.flightRemaining > 0) {
        player.action = 'flight';
        player.progress = state.flightElapsed / flightDuration;
      } else if (stumble > 0) {
        player.action = 'stumble';
        player.progress = 1 - stumble / STUMBLE_TIME;
      } else if (slide > 0) {
        player.action = 'slide';
        player.progress = 1 - slide / SLIDE_TIME;
      } else if (!ground) {
        player.action = 'jump';
        player.progress = clamp(airborne / (2 * jumpSpeed / (state.springActive ? GRAVITY : normalGravity)), 0, 1);
      } else {
        player.action = 'run';
        player.progress = (state.distance / 3) % 1;
      }
    }

    function step(dt) {
      const previousDistance = state.distance;
      const previous = trainRoofs ? { distance: previousDistance, x: state.player.x, y: state.player.y, surface: state.player.surface } : null;
      const doubleDistance = modernGear && state.multiplierRemaining > 0;
      state.elapsed += dt;
      state.speed = soloSpeed(previousDistance,state.tick) * (stumble > 0 ? 0.80 : 1);
      state.distance = Math.min(previousDistance + state.speed * dt, state.goal ?? Infinity);
      state.tick++;
      route.advance(state.objects, contacts, state.distance, dt);

      coyote = Math.max(0, coyote - dt);
      jumpBuffer = Math.max(0, jumpBuffer - dt);
      landingHold = timeLeft(landingHold, dt);
      slide = Math.max(0, slide - dt);
      if (nextSlide && slide === 0) startSlide();
      stumble = Math.max(0, stumble - dt);
      state.openingChaseRemaining = timeLeft(state.openingChaseRemaining, dt);
      const windOn = state.magnetRemaining > 0;
      state.magnetRemaining = timeLeft(state.magnetRemaining, dt);
      if (powerups && windOn && state.magnetRemaining === 0) emit('windOff');
      if (modernGear) {
        if (state.shoesRemaining > 0) {
          state.shoesRemaining = timeLeft(state.shoesRemaining, dt);
          if (!state.shoesRemaining) emit('shoesOff', undefined, { shoesBoosted: state.shoesJumping });
        }
        if (doubleDistance) {
          state.multiplierRemaining = timeLeft(state.multiplierRemaining, dt);
        }
      }
      if (state.chaseRemaining > 0) {
        state.chaseRemaining = timeLeft(state.chaseRemaining, dt);
        if (state.chaseRemaining === 0) {
          state.chaseStrikes = 0;
          emit('recover');
        }
      }
      if (state.shield) {
        state.protectorRemaining = timeLeft(state.protectorRemaining, dt);
        if (state.protectorRemaining === 0) {
          const protectionType = clearProtection();
          if (powerups) {
            emit('protectorOff', undefined, { protectionType });
          } else emit('protectorOff');
        }
      }
      if (state.elapsed - lastCoinTime > HARVEST_WINDOW) state.coinStreak = 0;
      horizontal(dt);
      if (nextLane !== null && switchProgress >= 1) {
        changeLane(nextLane, true);
        emit('switch');
      }
      if (state.flightRemaining > 0) fly(dt, previous);
      else vertical(dt, previous);
      if (marketControls && ground && !landingHold && jumpBuffer > 0 && stumble === 0) startJump();
      if (adaptiveFruit) updateFruitArcs();
      collect(previousDistance);
      const score = state.scoreBreakdown;
      const distancePoints = Math.floor(state.distance * 10);
      if (doubleDistance) score.multiplier += distancePoints - score.distance;
      score.distance = distancePoints;
      score.coins = state.coins * 50;
      score.harvest = state.harvestBonus;
      state.score = score.distance + score.coins + score.harvest + (modernGear ? score.multiplier : 0);
      if (doubleDistance && !state.multiplierRemaining) emit('multiplierOff');
      collide(previousDistance, previous);
      if (state.phase !== 'running') return;

      let nextTrain = null;
      for (const object of state.objects) {
        if (object.type !== 'moving') continue;
        const gap = object.start - state.distance;
        if (gap <= 0 || gap > trainWarningDistance) continue;
        if (!nextTrain || gap < nextTrain.gap) {
          const trainMoving = object.launchAt === undefined || state.distance >= object.launchAt;
          nextTrain = { lane: Math.round(object.x / LANE), gap, seconds: Math.max(0, gap)
            / (state.speed + (trainMoving ? object.approachSpeed ?? APPROACH_SPEED : 0)) };
        }
      }
      state.trainThreat = nextTrain;
      pose();
      if (state.goal !== null && state.distance >= state.goal) state.phase = 'finished';
    }

    function tick(dt) {
      if (state.phase !== 'running' || !Number.isFinite(dt) || dt <= 0) return;
      elapsedRemainder += Math.min(dt, 0.16);
      while (elapsedRemainder + 1e-10 >= STEP && state.phase === 'running') {
        elapsedRemainder -= STEP;
        step(STEP);
      }
    }

    function start() {
      if (state.phase === 'running' || state.phase === 'paused') return false;
      reset('running');
      return true;
    }

    function pause() {
      if (state.phase !== 'running') return false;
      state.phase = 'paused';
      return true;
    }

    function resume() {
      if (state.phase !== 'paused') return false;
      state.phase = 'running';
      return true;
    }

    reset('ready');
    return { getState: () => state, start, restart: () => reset('running'), pause, resume, command, tick };
  }

  return { create, STEP };
});
