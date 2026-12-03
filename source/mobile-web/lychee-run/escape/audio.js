(() => {
  'use strict';

  const tempo = 124;
  const subdivision = 30 / tempo;
  const bassLine = [98, 98, 116.54, 87.31, 98, 130.81, 116.54, 87.31];
  const melody = [392, 0, 466.16, 523.25, 0, 440, 392, 0, 349.23, 0, 392, 440, 0, 523.25, 466.16, 0];
  const runLead = [72, 0, 76, 79, 0, 76, 74, 67, 69, 72, 0, 76, 74, 0, 72, 0,
    67, 71, 74, 0, 77, 74, 71, 0, 69, 0, 72, 76, 74, 72, 0, 67,
    72, 0, 76, 79, 81, 79, 76, 74, 76, 74, 72, 69, 0, 72, 74, 76,
    77, 76, 74, 0, 72, 69, 65, 0, 71, 74, 77, 74, 0, 71, 67, 0];
  const runChords = [[48, 64, 67], [45, 60, 64], [43, 59, 62], [45, 62, 65],
    [48, 64, 67], [45, 60, 64], [41, 60, 65], [43, 59, 65]];
  const fruitSteps = [0, 2, 4, 5, 7, 9].map(semitones => 2 ** (semitones / 12));
  const fruitVariations = {
    H: { semitones:[0,2,4,7,9,12], seconds:.031, base:1490, attack:.00051 },
    I: { semitones:[0,3,5,7,10,12], seconds:.039, base:1320, attack:.00058 },
  };
  const fruitGap = .65;
  // The D loop is exported at 1.15370454× the source bed. Match the G review's
  // fruit-to-bed ratio (.46× source bed) at the normal .64 music/.72 effects mix.
  const chaseFruitGain = 1.1537045427712016 * .64 / (.46 * .72);
  // Seconds in the Kenney sample atlas, including the guard space between cues.
  const marketCues = {
    fruit: [0.050000, 0.057007],
    switch: [0.142018, 0.100998],
    jump: [0.278027, 0.151995],
    jumpBoost: [0.465034, 0.207007],
    slide: [0.707052, 0.213991],
    land: [0.956054, 0.132993],
    magnet: [1.312063, 0.218005],
    windOff: [1.565079, 0.190998],
    protectorReady: [1.791088, 0.142993],
    protectorOn: [1.969093, 0.206009],
    protectorOff: [2.210113, 0.190000],
    shieldUsed: [2.435125, 0.230000],
    flight: [2.700136, 0.253991],
    flightDescent: [2.989138, 0.217007],
    flightLand: [3.241156, 0.213991],
    shoesOn: [3.490159, 0.208005],
    shoesOff: [3.733175, 0.162993],
    multiplierOn: [3.931179, 0.283991],
    multiplierOff: [4.250181, 0.207007],
  };
  const marketMotion = new Set(['switch', 'jump', 'slide', 'land', 'springLand']);
  const marketBoard = new Set(['protectorReady', 'protectorOn', 'protectorOff', 'shieldUsed']);
  const reaNames = ['coin', 'swish', 'power', 'power-down', 'stumble', 'side-stumble', 'click', 'jetpack', 'magnet'];
  const reaPowerOn = new Set(['magnet', 'flight', 'shoesOn', 'multiplierOn', 'protectorReady', 'protectorOn',
    'shieldUsed', 'shield', 'spring']);
  const reaPowerOff = new Set(['windOff', 'flightLand', 'shoesOff', 'multiplierOff', 'protectorOff']);

  function makeFruitVariation(name, rate = 44100) {
    const { seconds, base, attack } = fruitVariations[name];
    const signal = new Float32Array(Math.round(seconds * rate));
    const turn = 2 * Math.PI;
    let seed = 0x61b19a7, previousNoise = 0, energy = 0;
    for (let i = 0; i < signal.length; i++) {
      const t = i / rate, phase = turn * base * t;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 0x80000000 - 1;
      const edge = (noise - previousNoise * .72) * Math.exp(-t / .00125);
      previousNoise = noise;
      const envelope = Math.min(1, (seconds - t) / .004) * (1 - Math.exp(-t / attack));
      const core = name === 'H'
        ? .85 * Math.sin(phase + .21) * Math.exp(-t / .0055)
          + .29 * Math.sin(phase * 1.62) * Math.exp(-t / .0034)
          + .20 * Math.sin(phase * 2.16 + .16) * Math.exp(-t / .0022)
        : .80 * Math.sin(phase + .17) * Math.exp(-t / .0060)
          + .27 * Math.sin(phase * 1.98 + .28) * Math.exp(-t / .0029)
          + .32 * Math.sin(phase * 1.50 + .64) * Math.exp(-t / .0046) * (1 - Math.exp(-t / .00148));
      signal[i] = (core + .11 * edge) * envelope;
      energy += signal[i] ** 2;
    }
    const scale = .075 * Math.sqrt(.04 * rate / energy);
    for (let i = 0; i < signal.length; i++) signal[i] *= scale;
    return signal;
  }

  function create({ edition = 9, presentationVersion = edition, courseTuning, courseMode } = {}) {
    const layeredMotion = edition >= 10;
    const shortFruitCue = presentationVersion >= 12;
    const expandedGear = edition >= 13;
    const clearMix = edition >= 14;
    const runnerTheme = presentationVersion >= 15;
    const chaseTrack = presentationVersion >= 17;
    const marketCourse = courseMode === 'market-five' || courseMode === 'market-thirty';
    const fiveGear = chaseTrack && (courseTuning === 'five-course' || marketCourse);
    const query = new URLSearchParams(window.location?.search);
    const marketMix = fiveGear && (marketCourse || query.get('scene') === 'market');
    const localRea = marketMix && query.get('sfx') === 'rea'
      && ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const localFruitStreak = localRea && query.get('fruit-pitch') === 'streak';
    const reaBytes = localRea ? reaNames.map(name => [name, fetch(new URL(`/local-rea-audio/${name}.wav`, window.location.origin))
      .then(response => response.ok ? response.arrayBuffer() : null).catch(() => null)]) : null;
    const marketSfxBytes = marketMix ? fetch(new URL('escape/assets/market-sfx.mp3', document.baseURI))
      .then(response => response.ok ? response.arrayBuffer() : null)
      .catch(() => null) : null;
    const sound = query.get('sound')?.toUpperCase();
    const variation = !localRea && chaseTrack && Object.hasOwn(fruitVariations, sound) ? sound : null;
    const cueSteps = variation ? fruitVariations[variation].semitones.map(semitones => 2 ** (semitones / 12)) : fruitSteps;
    const rushTrack = chaseTrack && query.get('music') === 'rush';
    const marketTrack = marketMix && !rushTrack;
    let beatStep = rushTrack ? 30 / 144 : marketTrack ? 30 / 150 : chaseTrack ? 30 / 122 : subdivision;
    const loadTrack = name => fetch(new URL(`escape/assets/${name}.mp3`, document.baseURI))
      .then(response => response.ok ? response.arrayBuffer() : null)
      .catch(() => null);
    const trackName = rushTrack ? 'fruit-freight-rush' : marketTrack ? 'market-chase' : 'chase-d';
    const trackBytes = chaseTrack ? loadTrack(trackName) : null;
    let themeLoading, sfxLoading;
    const heardFruit = presentationVersion >= 16 ? new Set() : null;
    const fruitPhrases = chaseTrack ? new Map() : null;
    let context, master, fx, music, musicBus, pursuit, rumble, rumbleFilter, rumbleGain, rotor, rotorGain, airFilter, airGain;
    let gearFx, warningDuckUntil = 0, magnetPulse = 0, multiplierPulse = 0;
    let fruitCue;
    let marketSfx;
    const reaClips = localRea ? new Map() : null;
    const reaLoops = localRea ? new Map() : null;
    const transientVoices = marketMix ? new Map() : null;
    const selectedCueTicks = localRea ? new Map() : null;
    let themeBuffer, themeVoice, themeOffset = 0;
    let lastFruitTime = -Infinity, lastFruitGroup = null, fruitIndex = 0, fruitDuckUntil = 0;
    let fruitBurst = 0, fruitPaused = false;
    let enabled = true, lastCoin = -1, coinStep = 0, lastFoot = 0, lastFootMark = null;
    let nextNote = 0, noteIndex = 0, lastElapsed = 0, duckUntil = 0;
    let lastBoardRemaining = 0;
    let musicEnabled = true, effectsEnabled = true, warnedTrain = null;

    function noiseBuffer(seconds, softened = false) {
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
      const data = buffer.getChannelData(0);
      let value = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        value = softened ? .81 * value + .19 * white : white;
        data[i] = value;
      }
      return buffer;
    }

    function makeFruitCue() {
      const duration = .089;
      const rate = context.sampleRate;
      const buffer = context.createBuffer(1, Math.ceil(rate * duration), rate);
      const samples = buffer.getChannelData(0);
      const turn = Math.PI * 2;
      for (let i = 0; i < samples.length; i++) {
        const time = i / rate;
        const envelope = Math.min(1, time / .0035) * Math.min(1, (duration - time) / .011);
        const body = .255 * Math.sin(turn * (1065 - 120 * time) * time) * Math.exp(-time * 57);
        const ring = .118 * Math.sin(turn * 1759 * time) * Math.exp(-time * 94);
        const tap = .050 * Math.sin(turn * 2860 * time) * Math.exp(-time * 212);
        samples[i] = envelope * (body + ring + tap);
      }
      return buffer;
    }

    function makeBrightFruitCue() {
      const duration = .168;
      const rate = context.sampleRate;
      const buffer = context.createBuffer(1, Math.round(rate * duration), rate);
      const samples = buffer.getChannelData(0);
      const turn = Math.PI * 2;
      let seed = 1789, fast = 0, slow = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const white = seed / 0x80000000 - 1;
        fast += (white - fast) * Math.min(1, 18000 / rate);
        slow += (white - slow) * Math.min(1, 4300 / rate);
        const strum = .20 * Math.sin(turn * (1460 + 220 * t) * t) * Math.exp(-63 * t);
        const ring = .25 * Math.sin(turn * 1894 * t) * Math.exp(-21 * t);
        const overtone = .097 * Math.sin(turn * 2681 * t) * Math.exp(-49 * t);
        const rim = .074 * Math.sin(turn * 3781 * t) * Math.exp(-86 * t);
        const tap = .135 * (fast - slow) * Math.exp(-180 * t);
        const envelope = Math.min(1, t / .0014, (duration - t) / .029);
        samples[i] = .82 * envelope * (strum + ring + overtone + rim + tap);
      }
      return buffer;
    }

    function makeGlassFruitCue() {
      // Use the audition's sample rate so its deterministic tap has the same samples on every device.
      const rate = 44100, duration = .064, turn = 2 * Math.PI;
      const buffer = context.createBuffer(1, Math.round(rate * duration), rate);
      const samples = buffer.getChannelData(0);
      let seed = 0x845fc98d, previousNoise = 0, energy = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        const swell = 1 - Math.exp(-t / .00082);
        const tail = Math.min(1, (duration - t) / .008);
        const phase = (turn * 1180) * t;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 0x80000000 - 1;
        const edge = (noise - previousNoise * .66) * Math.exp(-t / .00165);
        previousNoise = noise;
        const core = .76 * Math.sin(phase + .28) * Math.exp(-t / .010) +
          .51 * Math.sin(phase * 1.79 + .45) * Math.exp(-t / .0075) +
          .15 * Math.sin(turn * 565 * t + .65) * Math.exp(-t / .007) + .24 * edge;
        samples[i] = core * swell * tail;
        energy += samples[i] ** 2;
      }
      const scale = .075 * Math.sqrt(.04 * rate / energy);
      for (let i = 0; i < samples.length; i++) samples[i] *= scale;
      return buffer;
    }

    function makeRunTheme() {
      const rate = Math.min(context.sampleRate, 32000);
      const buffer = context.createBuffer(1, Math.round(rate * subdivision * runLead.length), rate);
      const samples = buffer.getChannelData(0);
      const turn = 2 * Math.PI;
      const pitch = note => 440 * 2 ** ((note - 69) / 12);
      let seed = 1889;
      const envelope = (t, duration, attack, release) => Math.min(1, t / attack, (duration - t) / release);

      function write(beat, duration, signedSample) {
        const from = Math.round(beat * subdivision * rate);
        const to = Math.min(samples.length, from + Math.round(duration * rate));
        for (let i = from; i < to; i++) samples[i] += .80 * signedSample((i - from) / rate);
      }

      function mallet(beat, note, duration, level, ring = .22) {
        const phase = turn * pitch(note);
        write(beat, duration, t => level * envelope(t, duration, .007, .052) * Math.exp(-7 * t)
          * (Math.sin(phase * t) + ring * Math.sin(phase * 2 * t) + .065 * Math.sin(phase * 3 * t)));
      }

      function percussion(beat, duration, level, bright) {
        let smooth = 0;
        write(beat, duration, t => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const white = seed / 0x80000000 - 1;
          smooth += (white - smooth) * Math.min(1, 9200 / rate);
          const color = bright ? white - smooth : smooth;
          return level * envelope(t, duration, .004, .025) * Math.exp(-22 * t) * color;
        });
      }

      for (const [beat, note] of runLead.entries()) {
        const inBar = beat % 8;
        const [root, third, fifth] = runChords[Math.floor(beat / 8)];
        if (note) mallet(beat, note, inBar === 7 ? .195 : .207, .34);
        if (inBar === 0 || inBar === 3 || inBar === 6) {
          mallet(beat, root, .202, inBar === 0 ? .34 : .24, .46);
          write(beat, .103, t => .24 * envelope(t, .103, .006, .028) * Math.exp(-20 * t)
            * Math.sin(turn * (160 - 410 * t) * t));
        }
        if (inBar === 2 || inBar === 6) {
          percussion(beat, .105, .26, false);
          mallet(beat, third, .12, .115);
          mallet(beat, fifth, .14, .11);
        }
        if (inBar % 2 === 1) percussion(beat, .073, .19, true);
      }
      return buffer;
    }

    async function enable() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio || !enabled) return;
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = .48;
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.ratio.value = 3.5;
        master.connect(compressor);
        fx = context.createGain();
        fx.gain.value = effectsEnabled ? .72 : 0;
        fx.connect(master);
        if (variation) {
          const samples = makeFruitVariation(variation);
          fruitCue = context.createBuffer(1, samples.length, 44100);
          fruitCue.getChannelData(0).set(samples);
        } else if (chaseTrack && !localRea) fruitCue = makeGlassFruitCue();
        else if (!localRea && shortFruitCue) fruitCue = clearMix ? makeBrightFruitCue() : makeFruitCue();
        const marketLoading = marketSfxBytes?.then(async bytes => {
          if (!bytes) return;
          const decoded = await context.decodeAudioData(bytes);
          const [offset, duration] = localRea ? marketCues.land : marketCues.multiplierOff;
          if (decoded.duration >= offset + duration) marketSfx = decoded;
        }).catch(() => {});
        sfxLoading = localRea ? Promise.all([marketLoading, ...reaBytes.map(([name, pending]) =>
          pending.then(async bytes => {
            if (bytes) reaClips.set(name, await context.decodeAudioData(bytes));
          }).catch(() => {}))]) : marketLoading;
        music = context.createGain();
        music.gain.value = 0;
        musicBus = context.createGain();
        musicBus.gain.value = musicEnabled ? 1 : 0;
        music.connect(musicBus).connect(master);
        if (chaseTrack) {
          const decodeTrack = async bytes => bytes && context.decodeAudioData(bytes).catch(() => null);
          themeLoading = trackBytes.then(async bytes => {
            themeBuffer = await decodeTrack(bytes);
            if (!themeBuffer && (rushTrack || marketTrack)) {
              beatStep = 30 / 122;
              themeBuffer = await decodeTrack(await loadTrack('chase-d'));
            }
            if (!themeBuffer) themeBuffer = makeRunTheme();
          });
        } else if (runnerTheme) themeBuffer = makeRunTheme();
        if (fiveGear) {
          gearFx = context.createGain();
          gearFx.gain.value = 0;
          gearFx.connect(fx);
        }
        pursuit = context.createGain();
        pursuit.gain.value = 0;
        pursuit.connect(music);

        rumble = context.createBufferSource();
        rumble.buffer = noiseBuffer(2, true);
        rumble.loop = true;
        rumbleFilter = context.createBiquadFilter();
        rumbleFilter.type = 'lowpass';
        rumbleFilter.frequency.value = 100;
        rumbleGain = context.createGain();
        rumbleGain.gain.value = 0;
        rumble.connect(rumbleFilter).connect(rumbleGain).connect(fx);
        rumble.start();
        rotor = context.createOscillator();
        rotor.type = 'triangle';
        rotor.frequency.value = 75;
        rotorGain = context.createGain();
        rotorGain.gain.value = 0;
        rotor.connect(rotorGain).connect(gearFx || fx);
        rotor.start();
        const air = context.createBufferSource();
        air.buffer = noiseBuffer(1.5,true);
        air.loop = true;
        airFilter = context.createBiquadFilter();
        airFilter.type = 'bandpass';
        airFilter.frequency.value = 550;
        airGain = context.createGain();
        airGain.gain.value = 0;
        air.connect(airFilter).connect(airGain).connect(gearFx || fx);
        air.start();
        if (chaseTrack) {
          const output = context.createGain();
          output.gain.value = 10 ** (1.5 / 20);
          compressor.connect(output).connect(context.destination);
        } else compressor.connect(context.destination);
      }
      if (context.state === 'suspended') await context.resume();
      await Promise.all([themeLoading, sfxLoading]);
    }

    function setEnabled(value) {
      enabled = value;
      if (master) {
        const now = context.currentTime;
        master.gain.setTargetAtTime(value ? .48 : 0, now, .02);
        if (!value) {
          pauseTheme(now);
          stopReaLoops(now);
          stopTransientVoices(now);
        }
      }
    }

    function setMix({ music: musicOn = true, effects: effectsOn = true } = {}) {
      musicEnabled = musicOn;
      effectsEnabled = effectsOn;
      if (!context) return;
      musicBus.gain.setTargetAtTime(musicOn ? 1 : 0, context.currentTime, .025);
      fx.gain.setTargetAtTime(effectsOn ? .72 : 0, context.currentTime, .025);
      if (!effectsOn) {
        stopReaLoops(context.currentTime);
        stopTransientVoices(context.currentTime);
      }
    }

    function tone(time, frequency, duration, volume, type = 'sine', end = frequency, bus = fx) {
      const osc = context.createOscillator(), shape = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, time);
      osc.frequency.exponentialRampToValueAtTime(end, time + duration);
      shape.gain.setValueAtTime(.0001, time);
      shape.gain.linearRampToValueAtTime(volume, time + .006);
      shape.gain.exponentialRampToValueAtTime(.0001, time + duration);
      osc.connect(shape).connect(bus);
      finishCue(osc, shape, { track: bus !== music && bus !== pursuit });
      osc.start(time);
      osc.stop(time + duration + .01);
    }

    function brush(time, duration, volume, frequency, q = .6, bus = fx) {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), shape = context.createGain();
      source.buffer = noiseBuffer(duration);
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = q;
      shape.gain.setValueAtTime(.0001, time);
      shape.gain.linearRampToValueAtTime(volume, time + .012);
      shape.gain.exponentialRampToValueAtTime(.0001, time + duration);
      source.connect(filter).connect(shape).connect(bus);
      finishCue(source, shape, { filter, track: bus !== music && bus !== pursuit });
      source.start(time);
    }

    function resetFruitRun() {
      fruitIndex = 0;
      lastFruitTime = -Infinity;
      lastFruitGroup = null;
      fruitPhrases?.clear();
    }

    function playMarketCue(name, now, rate = 1, level = .92, bus = fx) {
      if (!marketSfx || !Object.hasOwn(marketCues, name)) return false;
      const [offset, duration] = marketCues[name];
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = marketSfx;
      source.playbackRate.value = rate;
      gain.gain.value = level;
      source.connect(gain).connect(bus);
      finishCue(source, gain);
      source.start(now, offset, duration);
      return true;
    }

    function playReaCue(name, now, { rate = 1, level = .65, bus = fx, tight = false } = {}) {
      const buffer = reaClips?.get(name);
      if (!buffer) return false;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      gain.gain.value = level;
      source.connect(gain).connect(bus);
      finishCue(source, gain, { interfaceCue: name === 'click' });
      if (tight && buffer.duration > .14) {
        gain.gain.setValueAtTime(level, now + .12 / rate);
        gain.gain.linearRampToValueAtTime(0, now + .14 / rate);
        source.start(now, 0, .14);
      } else source.start(now);
      return true;
    }

    function finishCue(source, gain, { interfaceCue = false, filter, track = true } = {}) {
      if (track) transientVoices?.set(source, interfaceCue);
      source.onended = () => {
        if (track) transientVoices?.delete(source);
        source.disconnect();
        filter?.disconnect();
        gain?.disconnect();
      };
    }

    function stopTransientVoices(now, keepInterface = false) {
      for (const [source, interfaceCue] of transientVoices ?? []) {
        if (keepInterface && interfaceCue) continue;
        source.stop(now);
        transientVoices.delete(source);
      }
    }

    function useReaLoop(name, active, now, level = 0) {
      if (!reaLoops) return false;
      const playing = reaLoops.get(name);
      if (!active) {
        if (playing) {
          playing.gain.gain.setTargetAtTime(0, now, .012);
          playing.source.stop(now + .052);
          reaLoops.delete(name);
        }
        return false;
      }
      if (playing) {
        playing.gain.gain.setTargetAtTime(level, now, .037);
        return true;
      }
      const buffer = reaClips.get(name);
      if (!buffer) return false;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.setValueAtTime(0, now);
      gain.gain.setTargetAtTime(level, now, .037);
      source.connect(gain).connect(gearFx);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      reaLoops.set(name, { source, gain });
      source.start(now);
      return true;
    }

    function stopReaLoops(now) {
      useReaLoop('jetpack', false, now);
      useReaLoop('magnet', false, now);
    }

    function playFruit(now, event) {
      if (!effectsEnabled || fruitPaused) return;
      const identified = heardFruit && Number.isSafeInteger(event?.objectId);
      if (identified) {
        if (event.type !== 'pickup' || heardFruit.has(event.objectId)) return;
        heardFruit.add(event.objectId);
      }
      let playbackRate = 1;
      let close = now - lastCoin < .045;
      if (runnerTheme) {
        const received = Number.isInteger(event?.tick) ? event.tick / 120 : now;
        const group = event?.fruitGroup ?? null;
        if (fruitPhrases) {
          if (received < lastFruitTime) resetFruitRun();
          close = received - lastFruitTime < .045;
          for (const [key, phrase] of fruitPhrases) {
            if (received - phrase.time > fruitGap) fruitPhrases.delete(key);
          }
          const phrase = fruitPhrases.get(group);
          const step = phrase ? Math.min(phrase.step + 1, cueSteps.length - 1) : 0;
          fruitPhrases.set(group, { time: received, step });
          playbackRate = cueSteps[step];
        } else {
          if (received < lastFruitTime || received - lastFruitTime > fruitGap || group !== lastFruitGroup) resetFruitRun();
          playbackRate = fruitSteps[fruitIndex];
          fruitIndex = Math.min(fruitIndex + 1, fruitSteps.length - 1);
        }
        lastFruitTime = received;
        lastFruitGroup = group;
      }
      if (close && !identified) return;
      fruitBurst = close ? fruitBurst + 1 : 0;
      lastCoin = now;
      if (runnerTheme) fruitDuckUntil = now + (marketMix ? .095 : .068);
      const sampleRate = localFruitStreak ? playbackRate : 1;
      if (localRea) {
        playReaCue('coin', now, {
          rate: sampleRate, level: .78 * Math.sqrt(sampleRate / (1 + fruitBurst * .94)), tight: close
        });
        return;
      }
      const level = chaseTrack ? chaseFruitGain * Math.sqrt(playbackRate / (1 + fruitBurst * .82))
        : 1 / Math.sqrt(1 + fruitBurst * 1.45);
      if (!variation && playMarketCue('fruit', now, playbackRate, level * .78)) return;
      const source = context.createBufferSource();
      source.buffer = fruitCue;
      source.playbackRate.value = playbackRate;
      const gain = chaseTrack || fruitBurst ? context.createGain() : null;
      if (gain) {
        gain.gain.value = level;
        source.connect(gain).connect(fx);
      } else source.connect(fx);
      finishCue(source, gain);
      source.start(now);
    }

    function playMarketEffect(type, protection, event, now) {
      if (!marketSfx || (marketBoard.has(type) && protection !== 'board')) return false;
      let name = type === 'springLand' ? 'land' : type;
      if (event?.shoesBoosted && name === 'jump') name = 'jumpBoost';
      return playMarketCue(name, now, 1, .92, marketMotion.has(type) ? fx : gearFx);
    }

    function playSelectedEffect(type, event, now) {
      if (type === 'uiClick') return playReaCue('click', now, { level: .66 });
      if (fruitPaused || !Number.isInteger(event?.tick)) return;
      const key = type === 'springLand' ? 'land' : type;
      if ((selectedCueTicks.get(key) ?? -1) >= event.tick) return;
      selectedCueTicks.set(key, event.tick);
      if (key === 'land' && event.type === type) return playMarketCue('land', now);
      if (type === 'jump' || type === 'slide') return playReaCue('swish', now, { level: .82 });
      if (type === 'switch') return playReaCue('swish', now, { level: .42, tight: true });
      if (type === 'crash' || type === 'caught') return playReaCue('stumble', now);
      if (type === 'bump') return playReaCue('side-stumble', now, { level: .46 });
      if (reaPowerOn.has(type)) return playReaCue('power', now, { level: .52, bus: gearFx });
      if (reaPowerOff.has(type)) return playReaCue('power-down', now, { level: .52, bus: gearFx });
    }

    function playGearCue(type, protection, now) {
      const note = (delay, frequency, length, level, shape = 'sine', end = frequency) =>
        tone(now + delay, frequency, length, level, shape, end, gearFx);
      const sweep = (delay, length, level, frequency, q = .7) => brush(now + delay, length, level, frequency, q, gearFx);
      switch (type) {
        case 'magnet':
          sweep(0, .10, .085, 900, 1.35);
          note(0, 410, .10, .12, 'triangle', 550);
          note(.071, 735, .12, .068, 'sine', 650);
          return true;
        case 'windOff':
          note(0, 590, .14, .105, 'sine', 290);
          sweep(.04, .12, .055, 490);
          return true;
        case 'protectorReady':
          if (protection !== 'board') return false;
          note(0, 500, .069, .125, 'triangle', 280);
          sweep(.047, .041, .09, 930, 1.25);
          return true;
        case 'protectorOn':
          if (protection !== 'board') return false;
          note(0, 240, .10, .16, 'triangle', 109);
          sweep(.04, .13, .102, 515, 1.05);
          note(.08, 650, .08, .058, 'sine', 360);
          return true;
        case 'protectorOff':
          if (protection !== 'board') return false;
          sweep(0, .17, .095, 435, 1);
          note(.03, 360, .15, .083, 'sine', 190);
          return true;
        case 'shieldUsed':
          if (protection !== 'board') return false;
          note(0, 190, .16, .22, 'triangle', 65);
          sweep(0, .13, .19, 970, 1.06);
          sweep(.058, .09, .09, 1480, 1.35);
          return true;
        case 'flight':
          sweep(0, .20, .12, 650, 1.16);
          note(.022, 166, .24, .13, 'triangle', 430);
          return true;
        case 'flightDescent':
          sweep(0, .20, .073, 520, 1.03);
          note(.022, 504, .20, .105, 'sine', 240);
          return true;
        case 'flightLand':
          sweep(0, .14, .123, 325, 1.08);
          note(.023, 175, .12, .112, 'triangle', 76);
          return true;
        case 'shoesOn':
          sweep(0, .079, .093, 1080, 1.27);
          note(0, 367, .096, .12, 'triangle', 472);
          note(.082, 484, .12, .085, 'triangle', 638);
          return true;
        case 'shoesOff':
          note(0, 598, .105, .096, 'triangle', 365);
          note(.077, 327, .10, .067, 'sine', 215);
          return true;
        case 'multiplierOn':
          note(0, 674, .075, .12);
          note(.078, 894, .118, .096);
          note(.078, 1114, .101, .036);
          return true;
        case 'multiplierOff':
          note(0, 730, .078, .090);
          note(.073, 490, .125, .071);
          return true;
        default: return false;
      }
    }

    function duckForEffect(type, now) {
      if (['bump', 'caught', 'crash', 'shieldUsed'].includes(type)) duckUntil = Math.max(duckUntil, now + .38);
      else if (['magnet', 'protectorOn', 'spring', 'flight', 'flightDescent'].includes(type))
        duckUntil = Math.max(duckUntil, now + .21);
      else if (expandedGear && effectsEnabled && (type === 'shoesOn' || type === 'multiplierOn'))
        duckUntil = Math.max(duckUntil, now + .17);
    }

    function play(type, protection, event) {
      if (!context || context.state !== 'running' || !enabled || clearMix && !effectsEnabled) return;
      const now = context.currentTime;
      if (localRea) {
        if (type === 'pickup' || type === 'attract') return playFruit(now, event);
        if (type === 'lineDone' && lastFruitGroup === null) resetFruitRun();
        duckForEffect(type, now);
        return playSelectedEffect(type, event, now);
      }
      if (type === 'stationDispatch') {
        for (const [delay, low, high, length, volume] of [[0, 394, 513, .106, .20], [.155, 426, 557, .141, .23]]) {
          const at = now + delay;
          tone(at, low, length, volume, 'triangle', low * .96);
          tone(at + .008, high, length * .81, .082, 'sine', high * .975);
          brush(at, length * .86, .074, 920, 1.4);
        }
        return;
      }
      if (type === 'stationArrival') {
        for (const [offset, note] of [[0, 523.25], [.11, 659.25], [.22, 783.99]]) {
          tone(now + offset, note, .19, .10, 'sine');
          tone(now + offset, note * 2, .085, .029, 'triangle');
        }
        return;
      }
      if (type === 'stationResult') {
        tone(now, 442, .095, .097, 'triangle', 431);
        tone(now + .090, 332, .155, .108, 'sine', 329);
        return;
      }
      if (shortFruitCue) {
        if (type === 'pickup' || type === 'attract') return playFruit(now, event);
        if (runnerTheme && type === 'lineDone' && lastFruitGroup === null) resetFruitRun();
        if (type === 'lineDone' || type === 'harvest') return;
      }
      duckForEffect(type, now);
      if (playMarketEffect(type, protection, event, now)) return;
      if (fiveGear && playGearCue(type, protection, now)) return;
      if (type === 'pickup' || type === 'attract') {
        coinStep = now - lastCoin < .48 ? (coinStep + 1) % 5 : 0;
        lastCoin = now;
        const pitch = 766 * 2 ** (coinStep * 2 / 12);
        const onset = type === 'attract' ? now+.25 : now;
        if (type === 'attract') brush(now,.15,.062,995);
        tone(onset, pitch, .15, .19);
        tone(onset, pitch * 2.29, .10, .095);
        tone(onset + .013, pitch * 1.49, .10, .08, 'triangle');
      } else if (type === 'magnet') {
        if (clearMix) {
          brush(now, .095, .066, 1170, 1.05);
          tone(now, 476, .11, .115, 'triangle', 622);
          tone(now + .066, 699, .145, .099, 'sine', 693);
        } else {
          brush(now,.22,.10,870);
          [330, 494, 659].forEach((pitch, index) => tone(now + index * .053, pitch, .22, .13, 'sine'));
          tone(now+.19,272,.084,.075,'triangle',208);
        }
      } else if (type === 'windOff') {
        brush(now, clearMix ? .119 : .18, .064, 550);
        if (layeredMotion && !clearMix) brush(now+.10,.16,.043,375);
        tone(now, clearMix ? 491 : 385, .19, .074, 'sine', 180);
      } else if (type === 'protectorReady' || type === 'protectorOn') {
        brush(now,.065,.16,protection === 'board' ? 710 : 1580);
        tone(now, protection === 'board' ? 245 : 349, .17, .17, 'triangle', 550);
        tone(now + .041, protection === 'board' ? 490 : 670, .11, .080);
        if (protection === 'shield') brush(now+.115,.066,.097,925);
        if (type === 'protectorOn' && protection === 'board') brush(now+.13,.092,.072,570);
      } else if (type === 'protectorOff') {
        if (protection === 'board') brush(now,.24,.10,560);
        tone(now, protection === 'board' ? 320 : 480, .16, .085, 'sine', 190);
      } else if (type === 'shield' || type === 'finish') {
        const notes = type === 'finish' ? [392, 494, 587, 784] : [330, 440, 660];
        notes.forEach((pitch, index) => tone(now + index * .069, pitch, .24, .18, 'triangle'));
      } else if (type === 'shieldUsed') {
        brush(now, .29, .21, protection === 'board' ? 690 : 1240);
        tone(now, protection === 'board' ? 425 : 780, .25, .18, 'triangle', 220);
      } else if (type === 'lineDone') {
        const top = 766 * 2 ** ((coinStep * 2 + 7) / 12);
        tone(now+.059,top,.128,.11,'triangle',top);
        tone(now+.071,top*1.50,.091,.049,'sine');
      } else if (type === 'harvest') {
        tone(now,495,.080,.067,'sine',538);
      } else if (type === 'spring') {
        tone(now,153,.095,.19,'triangle',334);
        tone(now+.071,296,.29,.14,'sine',872);
        brush(now,.10,.08,540);
        tone(now+.132,430,.15,.08,'triangle',610);
      } else if (type === 'flight') {
        if (clearMix) {
          brush(now, .16, .09, 610, 1.1);
          tone(now + .022, 217, .25, .11, 'triangle', 479);
        } else {
          brush(now,.18,.13,790);
          tone(now+.054,264,.27,.12,'triangle',670);
          if (layeredMotion) brush(now+.11,.16,.052,930);
        }
      } else if (type === 'flightDescent') {
        tone(now,590,.22,.10,'sine',275);
      } else if (type === 'flightLand') {
        brush(now,.15,.13,335);
        tone(now+.030,150,.11,.088,'sine',88);
      } else if (expandedGear && effectsEnabled && type === 'shoesOn') {
        brush(now, .071, .087, 1210, 1.3);
        tone(now, 463, .105, .114, 'triangle', 533);
        tone(now + .079, 541, .133, .095, 'triangle', 718);
      } else if (expandedGear && effectsEnabled && type === 'shoesOff') {
        tone(now, 646, .12, .090, 'triangle', 414);
        brush(now + .069, .083, .063, 740, 1.2);
      } else if (expandedGear && effectsEnabled && type === 'multiplierOn') {
        tone(now, 784, .086, .112);
        tone(now + .079, 1175, .128, .097);
        tone(now + .079, 1568, .097, .038);
      } else if (expandedGear && effectsEnabled && type === 'multiplierOff') {
        tone(now, 784, .079, .081);
        tone(now + .067, 587, .125, .080);
      } else if (type === 'caught') {
        brush(now, .13, .20, 430);
        brush(now + .09, .16, .24, 300);
        tone(now + .08, 160, .27, .24, 'triangle', 65);
      } else if (type === 'crash' || type === 'bump') {
        const crash = type === 'crash';
        tone(now, crash ? 128 : 198, crash ? .3 : .14, crash ? .38 : .23, 'triangle', crash ? 44 : 88);
        brush(now, crash ? .24 : .12, crash ? .27 : .17, crash ? 300 : 780);
      } else if (type === 'switch') {
        brush(now, .11, .075, 770);
      } else if (type === 'jump') {
        if (clearMix) {
          brush(now + .02, .139, .13, 635, 1);
          if (event?.shoesBoosted) {
            if (fiveGear) {
              brush(now, .057, .096, 865, 1.1, gearFx);
              tone(now + .011, 214, .155, .146, 'triangle', 805, gearFx);
              tone(now + .067, 520, .093, .047, 'sine', 680, gearFx);
            } else tone(now + .017, 462, .112, .075, 'triangle', 688);
          }
        } else {
          brush(now, .12, .11, 520);
          tone(now, 217, .093, .06, 'sine', 295);
        }
      } else if (type === 'slide') {
        if (clearMix) {
          brush(now + .016, .171, .153, 535, .95);
          brush(now + .092, .13, .067, 308, .88);
        } else brush(now, .32, .17, 570);
      } else if (type === 'land' || type === 'springLand') {
        brush(now, .12, .15, 270);
        tone(now, 98, .07, .09, 'sine', 68);
      if (!marketMix && clearMix && event?.shoesBoosted) brush(now + .022, .068, .071, 805, 1.3);
      }
    }

    function startTheme(now) {
      if (!themeBuffer || themeVoice) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      const start = now + .008;
      source.buffer = themeBuffer;
      source.loop = true;
      source.connect(gain).connect(music);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, start + .014);
      source.start(start, themeOffset);
      themeVoice = { source, gain, start, offset: themeOffset };
      noteIndex = Math.ceil(themeOffset / beatStep);
      nextNote = start + Math.max(0, noteIndex * beatStep - themeOffset);
    }

    function pauseTheme(now, reset = false) {
      const voice = themeVoice;
      if (voice) {
        themeOffset = (voice.offset + Math.max(0, now - voice.start)) % themeBuffer.duration;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0, now, .011);
        voice.source.stop(now + .042);
        themeVoice = null;
      }
      if (reset) themeOffset = 0;
    }

    function scoreMusic(state, now, trainProximity) {
      if (state.elapsed < lastElapsed) {
        noteIndex = 0;
        nextNote = 0;
        lastCoin = -1;
        duckUntil = 0;
        fruitDuckUntil = 0;
        warnedTrain = null;
        resetFruitRun();
        pauseTheme(now, true);
      }
      lastElapsed = state.elapsed;
      if (state.phase !== 'running') {
        pauseTheme(now, state.phase !== 'paused');
        music.gain.setTargetAtTime(0, now, .065);
        pursuit.gain.setTargetAtTime(0, now, .12);
        nextNote = 0;
        return;
      }

      const pressure = state.chaseRemaining > 0 ? .92 : state.openingChaseRemaining > 0 ? .68 : 0;
      const ducking = now < duckUntil;
      const fruitSpace = runnerTheme && now < fruitDuckUntil;
      const fruitBedLevel = marketMix ? .70 : .82;
      const themeGain = (.64 - trainProximity * .28) * (fruitSpace ? fruitBedLevel : 1);
      const quiet = runnerTheme ? (ducking ? .275 : themeGain) : (ducking ? .17 : .37 - trainProximity * .18);
      const beginning = runnerTheme && !themeVoice;
      startTheme(now);
      music.gain.setTargetAtTime(quiet, now, ducking || fruitSpace ? .032 : beginning ? .026 : .18);
      pursuit.gain.setTargetAtTime(pressure, now, pressure ? .16 : .46);
      // Keep a short look-ahead so pause and the fixed run clock stay responsive.
      if (nextNote < now) nextNote = now + .012;
      while (nextNote < now + .085) {
        const beat = noteIndex % 8;
        if (!runnerTheme) {
          const bass = bassLine[Math.floor(noteIndex / 8) % bassLine.length];
          if (beat === 0 || beat === 5) tone(nextNote, bass, .19, .16, 'triangle', bass * .95, music);
          if (beat === 2 || beat === 6) {
            tone(nextNote, 588, .047, .13, 'sine', 360, music);
            brush(nextNote, .042, .055, 1210, 1.5, music);
          }
          const note = melody[noteIndex % melody.length];
          if (note) tone(nextNote, note, .115, .088, 'sine', note, music);
        }
        if (!fiveGear && clearMix && state.multiplierRemaining > 0 && noteIndex % 16 === 4 && pressure === 0 && trainProximity < .28)
          tone(nextNote, 659.25, .097, .055, 'sine', 659.25, music);
        if (pressure > 0) {
          const strong = beat % 2 === 0;
          brush(nextNote, .09, strong ? .112 : .062, strong ? 325 : 445, .76, pursuit);
          if (strong) tone(nextNote, 91, .092, .13, 'triangle', 49, pursuit);
        }
        nextNote += beatStep;
        noteIndex += 1;
      }
    }

    function update(state, stepDistance = 0) {
      if (heardFruit) {
        fruitPaused = state.phase === 'paused';
        if (state.elapsed < lastElapsed) {
          heardFruit.clear();
          selectedCueTicks?.clear();
          fruitBurst = 0;
          lastCoin = -1;
        }
      }
      const footMark = stepDistance > 0 && state.phase === 'running' ? Math.floor(state.distance / stepDistance) : null;
      const footfall = footMark !== null && lastFootMark !== null && footMark > lastFootMark;
      lastFootMark = footMark;
      if (!context) return;
      const now = context.currentTime;
      if (fiveGear && state.elapsed < lastElapsed) {
        magnetPulse = multiplierPulse = 0;
        warningDuckUntil = 0;
        stopReaLoops(now);
        stopTransientVoices(now, true);
      }
      if (!enabled) {
        if (runnerTheme && (state.elapsed < lastElapsed || state.phase !== 'running' && state.phase !== 'paused')) {
          pauseTheme(now, true);
          resetFruitRun();
        }
        if (runnerTheme) lastElapsed = state.elapsed;
        return;
      }
      if (state.phase !== 'running') {
        stopReaLoops(now);
        if (state.phase === 'paused') stopTransientVoices(now, true);
        if (gearFx) gearFx.gain.setTargetAtTime(0, now, .025);
        rumbleGain.gain.setTargetAtTime(0, now, .12);
        rotorGain.gain.setTargetAtTime(0,now,.06);
        airGain.gain.setTargetAtTime(0,now,.08);
        lastBoardRemaining = 0;
        scoreMusic(state, now, 0);
        return;
      }
      let train, passing = false;
      for (const object of state.objects) {
        if (object.type !== 'moving') continue;
        if (object.start <= state.distance) passing ||= object.end >= state.distance - 5;
        else if (!train || object.start < train.start) train = object;
      }
      const lead = train ? Math.max(0, train.start - state.distance) : 60;
      const range = state.rulesVersion === 2 ? 44 : 38;
      const proximity = Math.max(passing ? .88 : 0, 1 - lead / range);
      if (!localRea && (!clearMix || effectsEnabled) && train && train.id !== warnedTrain && state.trainThreat?.seconds >= .50 && state.trainThreat.seconds <= 1.7
        && lead > 0 && Math.abs(train.x - state.player.x) < 1.58 && state.player.y < 2) {
        warnedTrain = train.id;
        if (effectsEnabled) duckUntil = Math.max(duckUntil,now+(marketMix ? .40 : .28));
        warningDuckUntil = now + .25;
        tone(now, 326, .125, runnerTheme ? .168 : .125, 'triangle', 303);
        if (marketMix) tone(now+.135, 440, .112, .135, 'triangle', 417);
        brush(now+.034, .14, .097, 610, .8);
      }
      scoreMusic(state, now, proximity);
      const fan = Math.min(1,state.magnetRemaining/.94);
      const flight = Math.min(1,(state.flightRemaining || 0)/1.04,(state.flightElapsed || 0)/.49);
      if (localRea) {
        const picking = now < fruitDuckUntil;
        gearFx.gain.setTargetAtTime(Math.min(picking ? .62 : 1, 1 - proximity * .52), now, picking ? .012 : .073);
        useReaLoop('jetpack', effectsEnabled && flight > .16, now, .20 * flight);
        useReaLoop('magnet', effectsEnabled && fan > .03, now, .38 * fan);
        return;
      }
      rumbleFilter.frequency.setTargetAtTime(110 + proximity * 200, now, .12);
      rumbleGain.gain.setTargetAtTime(proximity * (state.rulesVersion === 2 ? .43 : .34), now, .10);
      const board = state.shield && state.protectionType === 'board' ? state.protectorRemaining : 0;
      const carve = layeredMotion && board>0 && state.player.action==='run'
        ? Math.min(1,Math.abs(state.player.lean||0)) : 0;
      if (!fiveGear) rotor.frequency.setTargetAtTime(47 + flight * 61, now, .11);
      if (fiveGear) {
        const alert = now < warningDuckUntil;
        const picking = now < fruitDuckUntil;
        const space = Math.min(alert ? .30 : 1, picking ? .62 : 1, 1 - proximity * .52);
        gearFx.gain.setTargetAtTime(space, now, alert || picking ? .012 : .073);
        const wheel = board > 0 && state.player.action === 'run' ? .54 + carve * .46 : 0;
        rotor.frequency.setTargetAtTime(flight > .01 ? 75 + flight * 89 : 92 + wheel * 26 + carve * 15, now, .11);
        rotorGain.gain.setTargetAtTime(flight * (marketMix ? .033 : .044) + wheel * .014 * (1 - flight), now, .06);
        airFilter.frequency.setTargetAtTime(335 + flight * (marketMix ? 425 : 235) + wheel * 150 + fan * 190, now, .10);
        airGain.gain.setTargetAtTime(Math.min(.060, fan * .010 + flight * (marketMix ? .055 : .044) + wheel * .035), now, .055);
        const elapsed = state.elapsed;
        if (!state.magnetRemaining) magnetPulse = 0;
        else if (!magnetPulse) magnetPulse = elapsed + .32;
        else if (elapsed >= magnetPulse && !alert && !picking && space > .56) {
          tone(now, 680, .055, .098, 'sine', 494, gearFx);
          magnetPulse = elapsed + .72;
        }
        if (!state.multiplierRemaining) multiplierPulse = 0;
        else if (!multiplierPulse) multiplierPulse = elapsed + 1.28;
        else if (elapsed >= multiplierPulse && !alert && !picking && space > .56) {
          tone(now, 748, .076, .053, 'sine', 762, gearFx);
          tone(now + .053, 943, .062, .038, 'sine', 931, gearFx);
          multiplierPulse = elapsed + 1.8;
        }
      } else if (clearMix) {
        const wheel = board > 0 && state.player.action === 'run' ? .45 + carve * .55 : 0;
        const space = (1 - proximity * .54) * (now - lastCoin < .093 ? .82 : 1);
        rotorGain.gain.setTargetAtTime(flight * .032 * space, now, .055);
        airFilter.frequency.setTargetAtTime(385 + fan * 410 + flight * 245 + wheel * 105, now, .10);
        airGain.gain.setTargetAtTime(Math.min(.048, fan * .018 + flight * .031 + wheel * .016) * space, now, .055);
      } else {
        rotorGain.gain.setTargetAtTime(flight*.047*(1-proximity*.42),now,.07);
        airFilter.frequency.setTargetAtTime(465+fan*470+flight*270+carve*95,now,.10);
        airGain.gain.setTargetAtTime(Math.min(.065,fan*.041+flight*.039+carve*.021)*(1-proximity*.41),now,.075);
      }
      if (!clearMix && [.86,.34].some(mark => lastBoardRemaining>mark && board>0&&board<=mark)) {
        brush(now,.083,.085,705);
      }
      lastBoardRemaining = board;
      const canUseTimedFootfall = stepDistance <= 0 && now - lastFoot > Math.max(.19, 1.65 / state.speed);
      if (state.player.action === 'run' && (footfall || canUseTimedFootfall)) {
        lastFoot = now;
        if (clearMix && board > 0) return;
        const cargoSurfaces = marketMix || state.mode === 'station-sample';
        if (clearMix && state.shoesRemaining > 0) {
          if (footMark === null || footMark % 2 === 0) brush(now, .053, .065, 794, 1.12);
          else brush(now, .057, .061, 390);
        } else if (cargoSurfaces && board <= 0 && ['parked', 'moving'].includes(state.player.surface)) {
          // A hollow deck knock sits below the higher glass-fruit note.
          const fundamental = footMark % 2 ? 194 : 166;
          tone(now, fundamental, .070, .074, 'sine', fundamental * .76);
          brush(now, .036, .048, 840);
        } else if (cargoSurfaces && board <= 0 && state.player.surface === 'ramp') {
          brush(now, .044, .083, 525);
          tone(now, 235, .036, .041, 'triangle', 162);
        } else if (board > 0 && !layeredMotion) brush(now,.077,.047,402);
        else if (board > 0 && carve>.48) brush(now,.071,.033,429);
        else if (board<=0) brush(now, .061, .085, state.player.y > 1 ? 650 : 330);
      }
    }

    return { enable, isReady: () => context?.state === 'running', setEnabled, setMix, play, update };
  }

  if (typeof module === 'object' && module.exports) module.exports = { makeFruitVariation, fruitVariations };
  else window.LycheeTrialAudio = { create };
})();
