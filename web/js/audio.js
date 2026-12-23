// All sound is synthesised: no audio files. The music is an original 8-bar loop.
(function (root) {
  'use strict';

  const note = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const PENTATONIC = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];

  // Chords (MIDI) and a sparse melody, one bar per entry, eight eighth-notes a bar.
  const BARS = [
    { bass: 41, chord: [57, 60, 64], tune: [81, 0, 84, 0, 79, 0, 0, 0] },
    { bass: 40, chord: [55, 59, 62], tune: [79, 0, 0, 76, 0, 0, 74, 0] },
    { bass: 38, chord: [53, 57, 60], tune: [77, 0, 81, 0, 0, 79, 0, 0] },
    { bass: 43, chord: [53, 59, 62], tune: [74, 0, 0, 0, 0, 0, 79, 81] },
    { bass: 36, chord: [52, 55, 59], tune: [84, 0, 83, 0, 79, 0, 0, 0] },
    { bass: 45, chord: [55, 60, 64], tune: [81, 0, 0, 79, 0, 76, 0, 0] },
    { bass: 38, chord: [53, 57, 60], tune: [77, 0, 0, 74, 0, 77, 0, 0] },
    { bass: 43, chord: [53, 59, 62], tune: [79, 0, 0, 0, 0, 0, 0, 0] },
  ];
  const EIGHTH = 60 / 100 / 2;

  function create() {
    let ctx = null, sfxBus, musicBus, noiseBuffer, timer = null;
    let next = 0, step = 0;
    const settings = { music: true, sfx: true };

    function unlock() {
      if (!ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        ctx = new AC({ latencyHint: 'interactive' });
        const master = ctx.createDynamicsCompressor();
        master.connect(ctx.destination);
        sfxBus = ctx.createGain();
        sfxBus.gain.value = 0.55;
        sfxBus.connect(master);
        musicBus = ctx.createGain();
        musicBus.gain.value = 0.22;
        musicBus.connect(master);
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        next = ctx.currentTime + 0.1;
        timer = setInterval(schedule, 60);
      }
      if (ctx.state === 'suspended') ctx.resume();
    }

    function tone(freq, o = {}) {
      const t = o.when || ctx.currentTime;
      const dur = o.dur || 0.15;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(o.vol || 0.3, t + (o.attack || 0.005));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(o.bus || sfxBus);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    function noise(o) {
      const t = o.when || ctx.currentTime;
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = noiseBuffer;
      filter.type = o.filter || 'lowpass';
      filter.frequency.setValueAtTime(o.freq, t);
      gain.gain.setValueAtTime(o.vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      src.connect(filter).connect(gain).connect(o.bus || sfxBus);
      src.start(t, Math.random() * 0.4);
      src.stop(t + o.dur);
    }

    // Marimba-like: a fundamental plus a short bright partial.
    function mallet(midi, o = {}) {
      tone(note(midi), Object.assign({ dur: 0.28, vol: 0.3 }, o));
      tone(note(midi) * 4, Object.assign({}, o, { dur: 0.05, vol: (o.vol || 0.3) * 0.25 }));
    }

    function schedule() {
      if (ctx.state !== 'running') return;
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + 0.25) {
        if (settings.music) {
          const bar = BARS[Math.floor(step / 8) % BARS.length];
          const beat = step % 8;
          const when = next;
          if (beat === 0 || beat === 3 || beat === 4) {
            tone(note(beat === 3 ? bar.bass + 7 : bar.bass), { when, dur: 0.42, vol: 0.5, type: 'triangle', bus: musicBus });
          }
          if (beat === 1 || beat === 4 || beat === 6) {
            for (const n of bar.chord) tone(note(n), { when, dur: 0.22, vol: 0.12, type: 'triangle', bus: musicBus });
          }
          if (bar.tune[beat]) mallet(bar.tune[beat], { when, vol: 0.22, dur: 0.6, bus: musicBus });
          noise({ when, dur: 0.035, vol: beat % 2 ? 0.10 : 0.05, freq: 7000, filter: 'highpass', bus: musicBus });
        }
        step++;
        next += EIGHTH;
      }
    }

    const sounds = {
      launch: () => mallet(79, { slide: note(91), dur: 0.2 }),
      paddle: () => mallet(67, { vol: 0.4, dur: 0.16 }),
      wall: () => tone(note(62), { dur: 0.06, vol: 0.14 }),
      break: (e) => mallet(PENTATONIC[Math.min(PENTATONIC.length - 1, e.combo - 1)], { vol: 0.26 }),
      hit: () => tone(note(64), { dur: 0.09, vol: 0.25, type: 'square' }),
      steel: () => { tone(1870, { dur: 0.18, vol: 0.12 }); tone(2790, { dur: 0.12, vol: 0.08 }); },
      explode: () => { noise({ dur: 0.45, vol: 0.7, freq: 900 }); tone(120, { slide: 40, dur: 0.35, vol: 0.5 }); },
      laser: () => tone(1500, { slide: 300, dur: 0.11, vol: 0.12, type: 'sawtooth' }),
      catch: () => mallet(74, { vol: 0.3 }),
      shield: () => tone(300, { slide: 900, dur: 0.3, vol: 0.3, type: 'triangle' }),
      pickup: (e) => {
        const bad = e.kind === 'narrow' || e.kind === 'fast';
        (bad ? [70, 66, 61] : [76, 80, 83, 88]).forEach((n, i) => mallet(n, { when: ctx.currentTime + i * 0.06, vol: 0.22 }));
      },
      lose: () => tone(440, { slide: 90, dur: 0.6, vol: 0.35, type: 'triangle' }),
      clear: () => [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => mallet(n, { when: ctx.currentTime + i * 0.11, vol: 0.3, dur: 0.5 })),
      over: () => [67, 63, 60, 55].forEach((n, i) => mallet(n, { when: ctx.currentTime + 0.5 + i * 0.22, vol: 0.3, dur: 0.5 })),
      move: () => tone(note(84), { dur: 0.05, vol: 0.12 }),
      select: () => { mallet(84, { vol: 0.2 }); mallet(91, { when: ctx.currentTime + 0.06, vol: 0.2 }); },
    };

    function play(name, event) {
      if (ctx && ctx.state === 'running' && settings.sfx && sounds[name]) sounds[name](event || {});
    }

    function suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); }

    return { unlock, play, suspend, settings };
  }

  root.Sound = { create };
})(this);
