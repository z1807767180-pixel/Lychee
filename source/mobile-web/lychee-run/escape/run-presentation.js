(() => {
  'use strict';

  const START_SECONDS = .62;
  const STATION_SECONDS = 5.4;
  const DISPATCH_SECONDS = .88;
  const INPUT_BLEND_SECONDS = .10;
  const IMPACT_SECONDS = .82;
  const CAUGHT_SECONDS = .88;
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const integer = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
  const kilometers = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const attendantAges = new WeakMap();
  const { STATION_ODOMETER_SCALE } = window.LycheeV6Course;

  function distanceLabel(distance, scaled = false) {
    // Score and collision use rule metres. The station HUD and result use the same odometer as the finish line.
    const meters = Math.floor(distance * (scaled ? STATION_ODOMETER_SCALE : 1));
    return meters < 1000 ? `${integer.format(meters)} 米` : `${kilometers.format(Math.floor(meters / 10) / 100)} 公里`;
  }

  function create() {
    let sequence = null;
    let yieldedAt = null;

    function wait() {
      sequence = { kind: 'station', age: 0, side: -1, duration: STATION_SECONDS };
      yieldedAt = null;
    }

    function dispatch() {
      sequence = { kind: 'dispatch', age: 0, side: -1, duration: DISPATCH_SECONDS };
      yieldedAt = null;
    }

    function start(fromStation = false) {
      sequence = { kind: 'start', age: 0, side: -1, duration: START_SECONDS, strength: fromStation ? .42 : 1 };
      yieldedAt = null;
    }

    function yieldToInput() {
      if (sequence?.kind === 'start' && yieldedAt === null) yieldedAt = sequence.age;
    }

    function lose(event) {
      const caught = event.reasonCode === 'caught';
      sequence = { kind: caught ? 'caught' : 'impact', age: 0, side: event.x > .6 ? 1 : -1,
        duration: caught ? CAUGHT_SECONDS : IMPACT_SECONDS };
      yieldedAt = null;
    }

    function advance(dt) {
      if (!sequence) return;
      if (sequence.kind === 'station') {
        sequence.age = (sequence.age + dt) % sequence.duration;
        return;
      }
      const end = yieldedAt === null ? sequence.duration : Math.min(sequence.duration, yieldedAt + INPUT_BLEND_SECONDS);
      sequence.age = Math.min(end, sequence.age + dt);
      if (sequence.kind === 'start' && sequence.age >= end) sequence = null;
    }

    function frame() {
      if (!sequence) return null;
      const { kind, age, side, duration, strength = 1 } = sequence;
      return { kind, age, side, progress: age / duration,
        weight: strength * (yieldedAt === null ? 1 : 1 - ease((age - yieldedAt) / INPUT_BLEND_SECONDS)) };
    }

    return { wait, dispatch, start, lose, yieldToInput, advance, frame,
      waiting: () => sequence?.kind === 'station',
      departing: () => sequence?.kind === 'dispatch',
      dispatched: () => sequence?.kind === 'dispatch' && sequence.age >= sequence.duration,
      reset: () => { sequence = null; yieldedAt = null; },
      settling: () => sequence !== null && sequence.kind !== 'station' && sequence.age < sequence.duration };
  }

  function poseHero(sequence, { root, pivot, rig }) {
    if (!sequence) return;
    const { kind, progress: p, side, weight } = sequence;
    if (kind === 'station') {
      const breath = Math.sin(p * 4 * Math.PI);
      const glanceDownTrack = ease((p - .06) / .13) * (1 - ease((p - .33) / .14));
      const checkStrap = ease((p - .49) / .10) * (1 - ease((p - .70) / .16));
      pivot.rotation.z += (breath * .022 + checkStrap * .042) * side;
      if (!rig) return;
      const { chest, head, legs, turnBone, worldUp, worldSide, worldForward } = rig;
      turnBone(chest, worldUp, side * (.18 * glanceDownTrack - .08 * checkStrap));
      turnBone(head, worldUp, side * .72 * glanceDownTrack);
      turnBone(head, worldSide, .19 * checkStrap - .035 * breath);
      const near = legs.find(leg => leg.side === side);
      if (near) {
        turnBone(near.arm, worldSide, -.37 * checkStrap);
        turnBone(near.arm, worldForward, .11 * side * checkStrap);
        turnBone(near.elbow, worldSide, -.92 * checkStrap);
      }
      return;
    }

    if (kind === 'dispatch') {
      const hears = ease(p / .18) * (1 - ease((p - .26) / .27));
      const steps = ease((p - .15) / .28) * (1 - ease((p - .83) / .17));
      const stride = sequence.age * Math.PI * 6.3;
      pivot.rotation.x += .15 * steps - .043 * hears;
      pivot.rotation.z += side * (-.072 * hears + .044 * steps * Math.sin(stride));
      if (!rig) return;
      const { chest, head, legs, turnBone, worldUp, worldSide } = rig;
      turnBone(chest, worldUp, side * .24 * hears);
      turnBone(head, worldUp, side * .62 * hears);
      turnBone(head, worldSide, -.14 * hears);
      for (const leg of legs) {
        const swing = Math.sin(stride) * leg.side;
        turnBone(leg.arm, worldSide, -.35 * swing * steps - .13 * hears);
        turnBone(leg.elbow, worldSide, -.59 * steps);
        turnBone(leg.thigh, worldSide, .40 * swing * steps);
        turnBone(leg.shin, worldSide, .47 * Math.max(0, -swing) * steps);
      }
      return;
    }

    if (kind === 'start') {
      const glance = ease(p / .34) * (1 - ease((p - .40) / .48)) * weight;
      const push = Math.sin(Math.PI * ease((p - .26) / .70)) * weight;
      pivot.rotation.x += .11 * push;
      if (!rig) return;
      const { chest, head, legs, turnBone, worldUp, worldSide } = rig;
      turnBone(chest, worldUp, side * .42 * glance);
      turnBone(head, worldUp, side * .99 * glance);
      turnBone(head, worldSide, -.13 * glance);
      for (const leg of legs) turnBone(leg.arm, worldSide, leg.side * .13 * push);
      return;
    }

    if (kind === 'caught') {
      const look = ease(p / .35);
      const recoil = ease(p / .14) * (1 - ease((p - .22) / .34));
      const brace = ease((p - .26) / .53);
      root.rotation.y += side * .55 * look;
      root.position.z -= .11 * recoil;
      pivot.rotation.x = -.14 * recoil + .13 * brace;
      pivot.rotation.z = side * (.10 * recoil + .08 * brace);
      if (!rig) return;
      const { chest, head, legs, turnBone, worldUp, worldSide, worldForward } = rig;
      turnBone(chest, worldUp, side * .39 * look);
      turnBone(head, worldUp, side * .67 * look);
      for (const leg of legs) {
        turnBone(leg.arm, worldSide, -.42 * brace - .21 * recoil);
        turnBone(leg.arm, worldForward, leg.side * (.24 * recoil + .32 * brace));
        turnBone(leg.elbow, worldSide, -.34 * brace);
      }
      return;
    }

    const throwForward = ease(p / .15) * (1 - ease((p - .22) / .33));
    const fall = ease((p - .13) / .62);
    const reach = ease(p / .19) * (1 - .57 * ease((p - .40) / .38));
    // Let the hands reach toward the obstacle while the torso stays behind its face.
    root.position.z -= .61 * ease(p / .17) + .18 * fall;
    root.position.x += side * .16 * fall;
    root.position.y -= .12 * fall;
    pivot.rotation.x = .63 * throwForward + .70 * fall;
    pivot.rotation.z = side * .64 * fall;
    if (!rig) return;
    const { chest, head, legs, turnBone, worldSide, worldForward } = rig;
    turnBone(chest, worldSide, .17 * fall);
    turnBone(head, worldSide, -.21 * reach);
    for (const leg of legs) {
      turnBone(leg.arm, worldSide, -.87 * reach);
      turnBone(leg.arm, worldForward, leg.side * .27 * reach);
      turnBone(leg.elbow, worldSide, -.41 * reach);
      turnBone(leg.thigh, worldSide, -.23 * fall);
      turnBone(leg.shin, worldSide, .30 * fall);
    }
  }

  function poseAttendant(sequence, { root, player, distance, mixer }) {
    if (sequence?.kind !== 'caught') {
      attendantAges.delete(root);
      return;
    }
    if (mixer) {
      const last = attendantAges.get(root) ?? 0;
      const age = Math.min(sequence.age, .53);
      const dt = age >= last ? age - last : age;
      mixer.update(dt * 1.18 * (1 - .72 * ease(age / .53)));
      attendantAges.set(root, age);
    }
    const approach = ease(sequence.progress / .69);
    const playerX = -player.x;
    const targetX = playerX + sequence.side * .54;
    root.position.x += (targetX - root.position.x) * approach;
    root.position.z += (distance - .67 - root.position.z) * approach;
    root.rotation.y += .26 * sequence.side * approach;
  }

  window.LycheeRunPresentation = { create, distanceLabel, poseHero, poseAttendant };
})();
