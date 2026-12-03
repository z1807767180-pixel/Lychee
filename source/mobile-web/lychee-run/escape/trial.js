(() => {
  'use strict';

  const track = document.querySelector('.track');
  const frame = track.querySelector('.frame');
  const elements = Object.fromEntries([
    'magnet', 'magnet-seconds', 'flight', 'flight-seconds', 'protector-detail', 'run-seed',
    'shoes', 'shoes-seconds', 'multiplier', 'multiplier-seconds', 'score-multiplier',
    'protector', 'overlay', 'status', 'primary', 'secondary',
    'home', 'final-score', 'final-coins', 'score', 'meters', 'hud-meters', 'coins', 'best-score', 'pause', 'sound', 'feedback'
  ].map(id => [id, document.getElementById(id)]));
  const { magnet, flight, protector, overlay, status, primary, secondary, pause, sound, feedback } = elements;
  const view = '3d-endless';
  const query = new URLSearchParams(location.search);
  const courseMode = query.get('mode') === 'endless' ? undefined : document.body.dataset.courseMode;
  if (!courseMode) delete document.body.dataset.courseMode;
  const sampleCourse = courseMode === 'station-sample';
  const seedText = sampleCourse ? '24' : query.get('seed');
  const fixedSeed = /^\d{1,10}$/.test(seedText || '') && Number(seedText) <= 0xffffffff ? Number(seedText) : null;
  const requestedEdition = Number(document.body.dataset.runnerEdition);
  const edition = [10, 12, 13, 14].includes(requestedEdition) ? requestedEdition : 9;
  const requestedPresentation = Number(document.body.dataset.runnerPresentation);
  const supportedPresentation = (edition === 10 && requestedPresentation === 11)
    || (edition === 14 && [15, 16, 17].includes(requestedPresentation));
  const presentationVersion = supportedPresentation ? requestedPresentation : edition;
  const courseTuning = document.body.dataset.courseTuning;
  const courseOptions = { edition, presentationVersion, courseTuning, courseMode: document.body.dataset.courseMode };
  const marketCourse = courseMode === 'market-five' || courseMode === 'market-thirty';
  const bestSuffix = sampleCourse ? '-station-2500' : marketCourse ? '-' + courseMode : '';
  const scoreRevision = ['24', '25'].includes(document.body.dataset.runnerRelease) ? '-r' + document.body.dataset.runnerRelease : '';
  const bestKey = `lychee.trial.orchard.best-escape-v${edition}${bestSuffix}${scoreRevision}`;
  const seedKey = `lychee.trial.orchard.last-seed-escape-v${edition}`;
  const keys = new Map(Object.entries({
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'slide', KeyS: 'slide', KeyQ: 'activate-protector'
  }));
  const effectSeconds = { pickup: .5, magnet: 1.45, protectorReady: 1.5, protectorOn: 1.1,
    shieldUsed: 1.15, protectorOff: 1.1, harvest: 1.05, bump: .4, recover: .95, crash: .72,
    jump: .3, land: .3, slide: .5, switch: .32, windOff: .72,
    spring: .82, springLand: .44, flight: .88, flightDescent: .83, flightLand: .55,
    shoesOn: .48, shoesOff: .35, multiplierOn: .45, multiplierOff: .35 };
  const flashTypes = new Set(['crash', 'bump']);
  const reduction = matchMedia('(prefers-reduced-motion: reduce)');
  const runPresentation = document.body.dataset.runSequences === 'true' ? window.LycheeRunPresentation : null;
  const runSequence = runPresentation?.create();
  const stationRelease = Boolean(runSequence && ['18', '19', '20', '21', '22', '23', '24', '25'].includes(document.body.dataset.runnerRelease));
  const runnerRelease = Number(document.body.dataset.runnerRelease);
  const gearTray = track.querySelector('.gear-tray');
  const defaultGearDurations = { magnet: 12, flight: 10, shoes: 12, multiplier: 12, board: 20, shield: 12 };
  const timedGear = ['magnet', 'flight', 'shoes', 'multiplier'];
  const gearStart = { magnet: 'magnet', flight: 'flight', shoesOn: 'shoes', multiplierOn: 'multiplier', protectorOn: 'protector' };
  const fullGearFrames = new Set();
  if (gearTray) mountGearTray();
  const audio = window.LycheeTrialAudio.create(courseOptions);
  let game = makeGame(fixedSeed ?? randomSeed());
  let openingLayout = window.LycheeV6Course?.describeOpening?.(game.getState().seed, courseOptions);
  let renderer, visual = 'loading', soundOn = true, pointer, protectorPress, boardTap;
  let frameRequest = 0, lastTimestamp = 0, effects = [], overlayPhase = '';
  let preparingSound = false, startAttempt = 0, cancelWarmup;
  const departureInputs = [];
  let scoreBand = -1, best = 0;
  try { best = Number(localStorage.getItem(bestKey)) || 0; } catch { /* The best can stay in this tab. */ }
  setText(elements['best-score'], best);

  function randomSeed() {
    return window.crypto.getRandomValues(new Uint32Array(1))[0];
  }

  function makeGame(routeSeed) {
    const course = window.LycheeV6Course;
    return window.LycheeV4Gameplay.create({ seed: routeSeed, onEvent, course: course.forSeed?.(routeSeed, courseOptions) ?? course,
      powerups: true, presentationVersion, rulesVersion: edition >= 12 ? edition : 7, advancedGear: window.LycheePowerupArt.advanced,
      edgeSwipe: presentationVersion === 17, runnerRelease });
  }

  function setText(element, value) {
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  }

  function setShown(element, visible) {
    if (element.hidden === visible) element.hidden = !visible;
  }

  function mountGearTray() {
    gearTray.querySelector('.power-state').insertBefore(elements.multiplier, elements.shoes);
    const timerBar = document.getElementById('gear-timer-bar');
    for (const id of [...timedGear, 'protector']) {
      const item = elements[id];
      const timer = elements[id === 'protector' ? 'protector-detail' : id + '-seconds'];
      item.className = 'gear-card';
      item.replaceChildren(timer);
      timer.className = 'gear-time';
      const icon = id === 'protector'
        ? '<use class="board-glyph" href="#gear-board"/><use class="shell-glyph" href="#gear-shield"/><path class="board-ready" d="M36 31 L42 35.5 L36 40 Z"/>'
        : '<use href="#gear-' + id + '"/>';
      item.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 50 50" aria-hidden="true"><use href="#timer-panel"/>' + icon + '</svg>');
      item.append(timerBar.content.cloneNode(true));
      if (id === 'shoes') {
        item.querySelector('svg').insertAdjacentHTML('beforeend',
          '<path class="shoe-landing-icon" d="M33 33 H37 V38 H40 L35 43 L30 38 H33 Z" fill="#ffe38a" stroke="#27365a" stroke-width="1"/>');
      }
    }
  }

  function gearClock(item, timer, remaining, duration, isSettling, freshlyPicked = false) {
    const fill = freshlyPicked ? 100 : remaining > 0 ? Math.round(Math.min(1, remaining / duration) * 200) / 2 : 0;
    if (item.dataset.fill !== String(fill)) {
      item.dataset.fill = fill;
      item.style.setProperty('--gear-fill', fill);
    }
    setText(timer, remaining > 0 ? Math.ceil(remaining) + ' 秒' : isSettling ? '落地中' : '');
  }

  function syncGearTray(state, running) {
    const visible = running || state.phase === 'paused';
    const durations = state.powerupDurations ?? defaultGearDurations;
    setShown(elements['score-multiplier'], running && state.multiplierRemaining > 0);
    for (const key of timedGear) {
      const item = elements[key];
      const remaining = state[key + 'Remaining'] ?? 0;
      const settling = key === 'shoes' && state.shoesJumping;
      setShown(item, visible && (remaining > 0 || settling));
      const freshlyPicked = fullGearFrames.delete(key) && remaining > 0;
      if (key === 'shoes') {
        const landing = String(Boolean(settling && !remaining));
        if (item.dataset.landing !== landing) item.dataset.landing = landing;
      }
      if (item.hidden) continue;
      const duration = key === 'flight' ? Math.max(durations.flight, remaining + (state.flightElapsed || 0)) : durations[key];
      gearClock(item, elements[key + '-seconds'], remaining, duration, settling, freshlyPicked);
    }
    const active = state.shield && state.protectorRemaining > 0;
    const boardFreshlyMounted = fullGearFrames.delete('protector') && active;
    setShown(protector, visible && (active || state.protectorOwned));
    if (protector.hidden) return;
    const kind = active ? state.protectionType || 'board' : 'board';
    const ready = running && !active && state.protectorOwned;
    const activeText = String(active);
    const disabledText = String(!ready);
    const label = active ? kind === 'shield' ? '荔壳护肩剩余时间' : '果木滑板剩余时间' : '使用果木滑板';
    if (protector.dataset.active !== activeText) protector.dataset.active = activeText;
    if (protector.dataset.kind !== kind) protector.dataset.kind = kind;
    if (protector.getAttribute('aria-disabled') !== disabledText) protector.setAttribute('aria-disabled', disabledText);
    if (protector.getAttribute('aria-label') !== label) protector.setAttribute('aria-label', label);
    gearClock(protector, elements['protector-detail'], active ? state.protectorRemaining : 0,
      durations[kind] ?? defaultGearDurations[kind], false, boardFreshlyMounted);
  }

  function onEvent(event) {
    effects.push({ ...event, age: 0 });
    if (gearTray && gearStart[event.type]) fullGearFrames.add(gearStart[event.type]);
    if (event.type === 'crash' && !reduction.matches) runSequence?.lose(event);
    const soundType = event.reasonCode === 'caught' ? 'caught' : event.type === 'pickup' && event.attracted
      ? 'attract' : event.type;
    if (event.type !== 'pullStart' && event.type !== 'pullCancel') audio.play(soundType, event.protectionType, event);
    if (!reduction.matches && flashTypes.has(event.type)) {
      feedback.removeAttribute('data-flash');
      void feedback.offsetWidth;
      feedback.dataset.flash = event.reasonCode === 'caught' ? 'caught' : event.type;
    }
    if (event.type === 'pickup' && !reduction.matches && typeof elements.coins.animate === 'function') {
      elements.coins.getAnimations().forEach(animation => animation.cancel());
      elements.coins.animate([{ transform: 'scale(1.08)', color: '#ffdf85' }, { transform: 'scale(1)' }], { duration: 180 });
    }
  }

  function setButtons(main = '', alternate = '') {
    primary.textContent = main;
    primary.hidden = !main;
    secondary.textContent = alternate;
    secondary.hidden = !alternate;
  }

  function syncOverlay(state) {
    let phase = visual === 'ready' ? state.phase : visual;
    if (preparingSound) phase = 'starting';
    if (phase === 'ready' && runSequence?.departing()) phase = 'departing';
    if (phase === 'failed' && (runSequence ? !reduction.matches && runSequence.settling()
      : effects.some(effect => effect.type === 'crash' && effect.age < .43))) phase = 'impact';
    if (phase === overlayPhase) return;
    overlayPhase = phase;
    overlay.dataset.phase = phase;
    overlay.hidden = phase === 'running' || phase === 'impact' || phase === 'departing';
    status.hidden = phase === 'ready';
    const isResult = phase === 'failed' || phase === 'finished';
    document.querySelector('.result')?.toggleAttribute('hidden', !isResult);
    elements.home?.toggleAttribute('hidden', !(isResult || phase === 'paused'));
    setShown(sound, ['ready', 'paused'].includes(phase));
    if (isResult && elements['final-score']) {
      setText(elements['final-score'], state.score.toLocaleString('zh-CN'));
      setText(elements['final-coins'], state.coins);
    }
    if (phase === 'loading' || phase === 'starting') {
      status.textContent = '加载中…';
      setButtons();
    } else if (phase === 'error') {
      status.textContent = '3D 加载失败';
      setButtons('重试');
    } else if (phase === 'ready') {
      setButtons('出发');
    } else if (phase === 'paused') {
      status.textContent = '已暂停';
      setButtons('继续', '重跑');
    } else if (phase === 'finished') {
      status.textContent = '顺利到站';
      setButtons('再跑一次');
      audio.play('stationArrival');
    } else if (phase === 'failed') {
      status.textContent = '本趟成绩';
      setButtons('再跑一次');
      if (stationRelease) audio.play('stationResult');
    }
  }

  function syncHud(state) {
    const meter = Math.floor(state.distance);
    const displayDistance = runPresentation?.distanceLabel(state.distance, stationRelease) ?? meter;
    setText(elements.meters, displayDistance);
    if (elements['hud-meters']) setText(elements['hud-meters'], displayDistance);
    setText(elements.coins, state.coins);
    const band = Math.floor(state.elapsed * 10);
    if (band !== scoreBand || state.phase !== 'running') {
      scoreBand = band;
      setText(elements.score, String(state.score).padStart(6, '0'));
    }
    if ((state.phase === 'failed' || state.phase === 'finished') && state.score > best) {
      best = state.score;
      setText(elements['best-score'], best);
      try { localStorage.setItem(bestKey, String(best)); } catch { /* The best can stay in this tab. */ }
    }
    const running = state.phase === 'running';
    setShown(elements.score.closest('.stats'), running);
    setShown(pause, running && visual === 'ready');
    if (gearTray) syncGearTray(state, running);
    else syncLegacyPowers(state, running);
    if (track.dataset.phase !== state.phase) track.dataset.phase = state.phase;
    if (track.dataset.meters !== String(meter)) track.dataset.meters = meter;
    const seedLink = elements['run-seed'];
    setShown(seedLink, !sampleCourse && (state.phase === 'failed' || state.phase === 'paused'));
    if (seedLink.dataset.seed !== String(state.seed)) {
      const replay = new URL(location.href);
      replay.searchParams.set('seed',state.seed);
      seedLink.dataset.seed = String(state.seed);
      seedLink.href = replay.href;
    }
    syncOverlay(state);
  }

  function syncLegacyPowers(state, running) {
    const active = running && state.shield;
    setShown(magnet, running && state.magnetRemaining > 0);
    setShown(flight, running && state.flightRemaining > 0);
    if (elements.shoes) {
      setShown(elements.shoes, running && (state.shoesRemaining > 0 || Boolean(state.shoesJumping)));
      if (!elements.shoes.hidden) setText(elements['shoes-seconds'], state.shoesRemaining > 0 ? `${Math.ceil(state.shoesRemaining)}″` : '↓');
    }
    if (elements.multiplier) {
      setShown(elements.multiplier, running && state.multiplierRemaining > 0);
      if (!elements.multiplier.hidden) setText(elements['multiplier-seconds'], `${Math.ceil(state.multiplierRemaining)}″`);
    }
    setShown(protector, active || (running && state.protectorOwned));
    if (!protector.hidden) {
      const activeText = String(active);
      if (protector.dataset.active !== activeText) {
        protector.dataset.active = activeText;
        protector.setAttribute('aria-disabled', activeText);
      }
      const detail = elements['protector-detail'];
      if (protector.dataset.kind !== state.protectionType) protector.dataset.kind = state.protectionType;
      setShown(detail, active);
      if (active) setText(detail, `${Math.ceil(state.protectorRemaining)}″`);
      const label = active ? state.protectionType === 'shield' ? '荔壳护肩剩余时间' : '果木滑板剩余时间' : '使用果木滑板';
      if (protector.getAttribute('aria-label') !== label) protector.setAttribute('aria-label', label);
    }
    if (!magnet.hidden) setText(elements['magnet-seconds'], `${Math.ceil(state.magnetRemaining)}″`);
    if (!flight.hidden) setText(elements['flight-seconds'], `${Math.ceil(state.flightRemaining)}″`);
  }

  function draw() {
    const state = game.getState();
    syncHud(state);
    const sequence = runSequence?.frame();
    const stage = sequence?.kind ?? '';
    if (track.dataset.sequence !== stage) track.dataset.sequence = stage;
    if (renderer) renderer.render({ ...state, effects, openingLayout, presentationVersion,
      runSequence: reduction.matches && stage !== 'station' ? null : sequence });
    audio.update(state, renderer?.footfallSpacing || 1.3);
  }

  function animate(timestamp) {
    frameRequest = 0;
    if (runSequence?.dispatched()) {
      enterRun(false, true);
      return;
    }
    const waiting = runSequence?.waiting() && !preparingSound;
    if (waiting && lastTimestamp && timestamp - lastTimestamp < 30) {
      schedule();
      return;
    }
    const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, .12) : 0;
    lastTimestamp = timestamp;
    if (game.getState().phase !== 'paused') runSequence?.advance(dt);
    if (game.getState().phase !== 'paused' && effects.length) {
      effects = effects.filter(effect => {
        effect.age += dt;
        return effect.age < (effectSeconds[effect.type] || .4);
      });
    }
    game.tick(dt);
    const phase = game.getState().phase;
    draw();
    if (phase === 'running' || runSequence?.departing() || (waiting && !reduction.matches)
      || (phase !== 'paused' && (effects.length || runSequence?.settling()))) schedule();
    else lastTimestamp = 0;
  }

  function schedule() {
    if (renderer && !frameRequest) frameRequest = requestAnimationFrame(animate);
  }

  async function loadRenderer() {
    visual = 'loading';
    track.dataset.view = view;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', '果运站 3D 赛道');
    frame.replaceChildren(canvas);
    draw();
    try {
      renderer = await window.LycheeTrialRenderers[view].create(canvas, { edition, presentationVersion });
      if (renderer.warmupPowerups) {
        draw();
        await new Promise(resolve => {
          let frame;
          const finish = () => { clearTimeout(timeout); cancelAnimationFrame(frame); resolve(); };
          const timeout = setTimeout(finish, 100);
          frame = requestAnimationFrame(() => { frame = requestAnimationFrame(finish); });
        });
        await renderer.warmupPowerups();
      }
      visual = 'ready';
      readyAtStation();
    } catch (failure) {
      renderer?.dispose();
      renderer = null;
      visual = 'error';
      console.warn('果运站画面未能启动', failure);
      draw();
    }
  }

  function prepareSound() {
    return new Promise(resolve => {
      let handle = 0, previous = 0, steady = 0, done = false;
      const limit = setTimeout(finish, 650);
      cancelWarmup = finish;
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(limit);
        if (handle) cancelAnimationFrame(handle);
        cancelWarmup = null;
        resolve();
      }
      function check(now) {
        if (previous) steady = now - previous < 34 ? steady + 1 : 0;
        previous = now;
        if (steady >= 3 || document.hidden) finish();
        else handle = requestAnimationFrame(check);
      }
      audio.enable().catch(() => {}).then(() => { if (!done) handle = requestAnimationFrame(check); });
    });
  }

  async function startOrResume(restart = false) {
    if (visual === 'error') { void loadRenderer(); return; }
    if (visual !== 'ready' || preparingSound || runSequence?.departing()) return;
    if (soundOn && !audio.isReady()) {
      const attempt = ++startAttempt;
      preparingSound = true;
      syncOverlay(game.getState());
      await prepareSound();
      if (attempt !== startAttempt) return;
      preparingSound = false;
      if (document.hidden || !document.hasFocus()) { draw(); return; }
    } else if (soundOn) void audio.enable().catch(() => {});
    audio.play('uiClick');
    if (stationRelease && game.getState().phase === 'ready') {
      audio.play('stationDispatch');
      if (!reduction.matches) {
        runSequence.dispatch();
        departureInputs.length = 0;
        lastTimestamp = 0;
        draw();
        schedule();
        return;
      }
    }
    enterRun(restart);
  }

  function readyAtStation() {
    if (stationRelease) {
      departureInputs.length = 0;
      runSequence.wait();
      lastTimestamp = 0;
    }
    draw();
    if (stationRelease && !reduction.matches) schedule();
  }

  function enterRun(restart = false, fromStation = false) {
    if (!restart && game.getState().phase === 'paused') game.resume();
    else {
      effects = [];
      fullGearFrames.clear();
      game.restart();
      if (!reduction.matches) runSequence?.start(fromStation);
      else runSequence?.reset();
      for (const action of departureInputs.splice(0)) command(action);
      try { localStorage.setItem(seedKey,String(game.getState().seed)); } catch { /* The replay link stays visible. */ }
    }
    if (!fromStation || runnerRelease < 25) pointer = null;
    boardTap = null;
    scoreBand = -1;
    lastTimestamp = 0;
    track.focus({ preventScroll: true });
    draw();
    schedule();
  }

  function pauseOnExit(withCue = false) {
    pointer = null;
    boardTap = null;
    protectorPress = null;
    if (preparingSound) {
      preparingSound = false;
      startAttempt++;
      cancelWarmup?.();
      readyAtStation();
      return;
    }
    if (runSequence?.departing()) {
      if (frameRequest) cancelAnimationFrame(frameRequest);
      frameRequest = 0;
      readyAtStation();
      return;
    }
    if (!game.pause()) return;
    if (withCue === true) audio.play('uiClick');
    lastTimestamp = 0;
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    draw();
  }

  function togglePause() {
    if (game.getState().phase === 'paused') void startOrResume();
    else pauseOnExit(true);
  }

  function readGesture(event) {
    if (!pointer || pointer.id !== event.pointerId) return;
    if (pointer.consumed) {
      if (event.type !== 'pointermove') return;
      const { horizontal, direction, turn, across } = pointer;
      const axis = horizontal ? event.clientX : event.clientY;
      const cross = horizontal ? event.clientY : event.clientX;
      const reversal = (turn - axis) * direction;
      if (reversal <= 0) {
        pointer.turn = axis;
        pointer.across = cross;
        return;
      }
      const deliberate = Math.max(13, pointer.threshold * 1.25);
      if (reversal < deliberate || reversal < Math.abs(cross - across) * 1.15) return;
      sendGesture(event, horizontal, -direction);
      return;
    }
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    const horizontal = Math.abs(dx), vertical = Math.abs(dy);
    if (Math.max(horizontal, vertical) > 9) {
      pointer.moved = true;
      boardTap = null;
    }
    const distance = Math.max(horizontal, vertical);
    if (distance < pointer.threshold) return;
    // A near-diagonal stroke gets two pixels to clarify its axis, even while held.
    if (event.type === 'pointermove' && distance < pointer.threshold + 2
      && Math.min(horizontal, vertical) * 1.12 > distance) return;
    sendGesture(event, horizontal > vertical, Math.sign(horizontal > vertical ? dx : dy));
  }

  function sendGesture(event, horizontal, direction) {
    pointer.consumed = true;
    pointer.horizontal = horizontal;
    pointer.direction = direction;
    pointer.turn = horizontal ? event.clientX : event.clientY;
    pointer.across = horizontal ? event.clientY : event.clientX;
    command(horizontal ? (direction < 0 ? 'left' : 'right') : (direction < 0 ? 'jump' : 'slide'));
  }

  function command(action) {
    if (runSequence?.departing()) {
      if (action === 'activate-protector') return false;
      if (runnerRelease < 25) departureInputs.length = 0;
      departureInputs.push(action);
      return true;
    }
    const accepted = game.command(action);
    if (accepted) runSequence?.yieldToInput();
    return accepted;
  }

  frame.addEventListener('pointerdown', event => {
    if ((game.getState().phase !== 'running' && !runSequence?.departing()) || !event.isPrimary || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, pressed: event.timeStamp, consumed: false,
      threshold: Math.min(20, Math.max(10, track.clientWidth * .030)) };
    event.target.setPointerCapture(event.pointerId);
  });
  frame.addEventListener('pointermove', readGesture);
  frame.addEventListener('pointerup', event => {
    readGesture(event);
    if (pointer?.id !== event.pointerId) return;
    const { moved, consumed, pressed } = pointer;
    pointer = null;
    const state = game.getState();
    if (event.pointerType !== 'touch' || moved || consumed || event.timeStamp - pressed > 235
      || !state.protectorOwned || state.shield) {
      boardTap = null;
      return;
    }
    if (boardTap && event.timeStamp - boardTap.at <= 325
      && Math.hypot(event.clientX - boardTap.x, event.clientY - boardTap.y) <= 32) {
      activateProtector();
      return;
    }
    boardTap = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  });
  for (const type of ['pointercancel', 'lostpointercapture']) frame.addEventListener(type, event => {
    if (pointer?.id === event.pointerId) {
      pointer = null;
      boardTap = null;
    }
  });
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyP' || event.code === 'Escape') { event.preventDefault(); togglePause(); return; }
    if ((game.getState().phase !== 'running' && !runSequence?.departing()) || event.target instanceof HTMLButtonElement) return;
    const action = keys.get(event.code);
    if (action) { event.preventDefault(); command(action); }
  });
  primary.addEventListener('click', () => {
    if (fixedSeed === null && game.getState().phase === 'failed') {
      game = makeGame(randomSeed());
      openingLayout = window.LycheeV6Course?.describeOpening?.(game.getState().seed, courseOptions);
    }
    void startOrResume();
  });
  elements.home?.addEventListener('click', () => {
    if (!['failed', 'finished', 'paused'].includes(game.getState().phase)) return;
    audio.play('uiClick');
    game = makeGame(fixedSeed ?? randomSeed());
    openingLayout = window.LycheeV6Course?.describeOpening?.(game.getState().seed, courseOptions);
    effects = [];
    runSequence?.reset();
    pointer = null;
    boardTap = null;
    lastTimestamp = 0;
    scoreBand = -1;
    readyAtStation();
    primary.focus({ preventScroll: true });
  });
  secondary.addEventListener('click', () => void startOrResume(true));
  function activateProtector() {
    if (!game.getState().protectorOwned || !command('activate-protector')) return;
    boardTap = null;
    track.focus({ preventScroll: true });
  }

  protector.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && event.isPrimary && game.getState().protectorOwned) {
      protectorPress = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  protector.addEventListener('pointerup', event => {
    if (protectorPress?.id !== event.pointerId) return;
    const { x, y } = protectorPress;
    protectorPress = null;
    if (Math.hypot(event.clientX - x, event.clientY - y) <= 12
      && protector.contains(document.elementFromPoint(event.clientX, event.clientY))) activateProtector();
  });
  protector.addEventListener('pointercancel', () => { protectorPress = null; });
  protector.addEventListener('click', activateProtector);
  pause.addEventListener('pointerup', event => {
    if (event.isPrimary && event.pointerType === 'touch'
      && pause.contains(document.elementFromPoint(event.clientX, event.clientY))) pauseOnExit(true);
  });
  pause.addEventListener('click', () => pauseOnExit(true));
  sound.addEventListener('click', () => {
    soundOn = !soundOn;
    sound.setAttribute('aria-pressed', String(soundOn));
    sound.setAttribute('aria-label', soundOn ? '关闭声音' : '开启声音');
    const label = sound.querySelector('.sound-label');
    if (label) setText(label, soundOn ? '声音开' : '声音关');
    audio.setEnabled(soundOn);
    if (soundOn) {
      void audio.enable().then(() => {
        audio.play('uiClick');
        if (game.getState().phase === 'running') schedule();
      }).catch(() => {});
    }
    if (game.getState().phase === 'running') track.focus({ preventScroll: true });
  });
  window.addEventListener('blur', pauseOnExit);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnExit(); });
  window.addEventListener('resize', schedule);
  if (typeof ResizeObserver === 'function') new ResizeObserver(schedule).observe(track);
  void loadRenderer();
})();
