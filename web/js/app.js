// The controller: screens, settings, input handling and the per-frame update.
(function (root) {
  'use strict';
  const { Game, Levels, Bot } = root;

  const SAVE_KEY = 'duobreaker.v1';
  const SENSITIVITY = [1, 1.5, 2, 2.5, 3];
  const STAGE_COUNT = Levels.STAGES.length;

  function load() {
    const data = { mode: 'trackpad', sens: 1.5, music: true, sfx: true, best: 0, cleared: [] };
    try { Object.assign(data, JSON.parse(root.localStorage.getItem(SAVE_KEY) || '{}')); } catch (_) { /* fresh start */ }
    return data;
  }

  function create({ scene, hud, sound, vibrate }) {
    const save = load();
    const held = new Set();
    let axis = 0;
    let screen = 'title';
    let optionsFrom = 'title';
    let sel = 0;
    let game = null;
    let time = 0;
    let fingerDown = false;
    let demo = null, demoBot = null, demoStage = 0;

    function persist() {
      try { root.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) { /* storage disabled */ }
    }

    function applySound() {
      sound.settings.music = save.music;
      sound.settings.sfx = save.sfx;
    }
    applySound();

    function startDemo() {
      demo = Game.create({ level: demoStage % STAGE_COUNT, lives: 99 });
      demoStage++;
      demoBot = Bot.create();
    }
    startDemo();

    function show(next, index = 0) {
      screen = next;
      sel = index;
      fingerDown = false;
      held.clear();
      if (game) game.holding = false;
    }

    function startStage(level, carry) {
      game = Game.create({ level, lives: carry ? Math.max(carry.lives, 3) : 3, score: carry ? carry.score : 0 });
      scene.reset();
      hud.reset();
      show('playing');
    }

    const continueStage = () => {
      for (let i = 0; i < STAGE_COUNT; i++) if (!save.cleared[i]) return i;
      return 0;
    };

    function items() {
      const toggle = (on) => (on ? 'On' : 'Off');
      switch (screen) {
        case 'title': {
          const next = continueStage();
          return [
            { id: 'play', label: next ? `Continue: Stage ${next + 1}` : 'Start Game' },
            { id: 'select', label: 'Choose Stage' },
            { id: 'help', label: 'How to Play' },
            { id: 'options', label: 'Options' },
          ];
        }
        case 'options':
          return [
            { id: 'mode', label: `Touchpad: ${save.mode === 'direct' ? 'Direct' : 'Trackpad'}` },
            { id: 'sens', label: `Trackpad speed: ${save.sens}×` },
            { id: 'music', label: `Music: ${toggle(save.music)}` },
            { id: 'sfx', label: `Sound effects: ${toggle(save.sfx)}` },
            { id: 'back', label: 'Back' },
          ];
        case 'paused':
          return [
            { id: 'resume', label: 'Resume' },
            { id: 'restart', label: 'Restart Stage' },
            { id: 'options', label: 'Options' },
            { id: 'title', label: 'Quit to Title' },
          ];
        case 'clear': return [{ id: 'next', label: 'Next Stage' }, { id: 'title', label: 'Title Screen' }];
        case 'over': return [{ id: 'restart', label: 'Try Again' }, { id: 'title', label: 'Title Screen' }];
        case 'win': return [{ id: 'title', label: 'Title Screen' }];
        case 'help': return [{ id: 'back', label: 'Back' }];
        case 'select':
          return Levels.STAGES.map((s, i) => ({ id: 'stage:' + i, label: s.name })).concat({ id: 'back', label: 'Back' });
        default: return [];
      }
    }

    function activate(id) {
      sound.play('select');
      if (id.startsWith('stage:')) return startStage(Number(id.slice(6)));
      switch (id) {
        case 'play': startStage(continueStage()); break;
        case 'select': show('select', continueStage()); break;
        case 'help': show('help'); break;
        case 'options': optionsFrom = screen; show('options'); break;
        case 'resume': show('playing'); break;
        case 'pause': if (screen === 'playing') show('paused'); break;
        case 'restart': startStage(game.levelIndex); break;
        case 'next':
          if (game.levelIndex + 1 < STAGE_COUNT) startStage(game.levelIndex + 1, game);
          else show('win');
          break;
        case 'title': game = null; scene.reset(); hud.reset(); startDemo(); show('title'); break;
        case 'back':
          if (screen === 'options') show(optionsFrom, optionsFrom === 'paused' ? 2 : 3);
          else show('title', screen === 'select' ? 1 : 2);
          break;
        case 'mode': save.mode = save.mode === 'direct' ? 'trackpad' : 'direct'; persist(); break;
        case 'sens': cycleSensitivity(1); break;
        case 'music': save.music = !save.music; applySound(); persist(); break;
        case 'sfx': save.sfx = !save.sfx; applySound(); persist(); break;
      }
    }

    function cycleSensitivity(direction) {
      const i = SENSITIVITY.indexOf(save.sens);
      save.sens = SENSITIVITY[(i + direction + SENSITIVITY.length) % SENSITIVITY.length];
      persist();
    }

    function navigate(key) {
      const list = items();
      if (!list.length) return;
      if (screen === 'select') {
        const step = { left: -1, right: 1, up: -4, down: 4 }[key];
        if (sel === STAGE_COUNT) sel = key === 'up' ? STAGE_COUNT - 3 : key === 'down' ? 1 : sel;
        else if (sel + step >= STAGE_COUNT) sel = key === 'down' ? STAGE_COUNT : 0;
        else sel = (sel + step + list.length) % list.length;
      } else if (screen === 'options' && (key === 'left' || key === 'right')) {
        if (list[sel].id === 'sens') cycleSensitivity(key === 'left' ? -1 : 1);
        else if (list[sel].id !== 'back') activate(list[sel].id);
        return;
      } else {
        sel = (sel + (key === 'up' || key === 'left' ? -1 : 1) + list.length) % list.length;
      }
      sound.play('move');
    }

    const FACE = ['a', 'b', 'x', 'y'];

    function onKey(key, down) {
      const fresh = down && !held.has(key);
      if (down) held.add(key); else held.delete(key);
      if (screen === 'playing') {
        if (FACE.includes(key)) {
          game.holding = down || fingerDown;
          if (fresh) game.action();
        }
        if (fresh && (key === 'start' || key === 'back')) show('paused');
      } else if (fresh) {
        if (key === 'up' || key === 'down' || key === 'left' || key === 'right') navigate(key);
        else if (key === 'a') activate(items()[sel].id);
        else if (key === 'start') {
          if (screen === 'paused') activate('resume');
          else activate(items()[sel].id);
        } else if (key === 'b' || key === 'back') {
          if (screen === 'paused') activate('resume');
          else if (screen === 'options' || screen === 'help' || screen === 'select') activate('back');
        }
      }
    }

    let axisLatch = 0, axisLatchY = 0;
    function onAxis(x, y) {
      axis = x;
      // In menus the stick acts like the d-pad, once per push.
      for (const [value, neg, pos, isY] of [[x, 'left', 'right', false], [y, 'up', 'down', true]]) {
        const dir = value > 0.6 ? 1 : value < -0.6 ? -1 : 0;
        const last = isY ? axisLatchY : axisLatch;
        if (dir && dir !== last && screen !== 'playing') navigate(dir < 0 ? neg : pos);
        if (isY) axisLatchY = dir; else axisLatch = dir;
      }
    }

    /** Messages from the touch screen, mouse, keyboard or native controller. */
    function receive(m) {
      sound.unlock();
      switch (m.t) {
        case 'key': onKey(m.k, m.down); break;
        case 'axis': onAxis(m.x, m.y || 0); break;
        case 'menu': if (m.id === 'mode' || m.id === 'sens' || items().some((i) => i.id === m.id) || (m.id === 'pause' && screen === 'playing')) activate(m.id); break;
        case 'pause': if (screen === 'playing') show('paused'); break;
        case 'drag': if (screen === 'playing') game.movePaddleBy((m.d / 640) * Game.W * save.sens); break;
        case 'abs':
          if (screen === 'playing') {
            const reach = Game.W / 2 - game.paddle.w / 2;
            game.setPaddleX(-reach + m.f * 2 * reach);
          }
          break;
        case 'tap': if (screen === 'playing') game.action(); break;
        case 'hold':
          fingerDown = m.on;
          if (screen === 'playing') game.holding = m.on || FACE.some((k) => held.has(k));
          break;
      }
    }

    function steer(dt) {
      let v = 0;
      if (Math.abs(axis) > 0.16) {
        const amount = (Math.abs(axis) - 0.16) / 0.84;
        v = Math.sign(axis) * Math.pow(Math.min(1, amount), 1.7) * 27;
      }
      if (held.has('left')) v = -21;
      if (held.has('right')) v = 21;
      if (held.has('r1')) v *= 1.7;
      if (held.has('l1')) v *= 0.42;
      if (v) game.movePaddleBy(v * dt);
    }

    function updateDemo(dt) {
      demoBot(demo, dt);
      demo.events.length = 0;
      demo.update(dt);
      scene.react(demo.events);
      if (demo.phase === 'clear' || demo.phase === 'over' || demo.time > 45) startDemo();
    }

    function updateGame(dt) {
      steer(dt);
      game.update(dt);
      const events = game.events.splice(0);
      scene.react(events);
      for (const e of events) {
        sound.play(e.type, e);
        if (e.type === 'pickup') hud.popup(e.kind, e.x, e.y);
        if (e.type === 'lose') vibrate(70);
        if (e.type === 'explode') vibrate(25);
      }
      if (game.score > save.best) save.best = game.score;
      if (game.phase === 'clear' && game.phaseTime > 1.0) {
        save.cleared[game.levelIndex] = true;
        persist();
        show(game.levelIndex + 1 < STAGE_COUNT ? 'clear' : 'win');
      } else if (game.phase === 'over' && game.phaseTime > 1.0) {
        persist();
        show('over');
      }
    }

    // While a finished or paused stage is on screen the world keeps animating,
    // but the simulation only advances during play (or the stage's last moment).
    function update(dt) {
      time += dt;
      if (screen === 'playing') updateGame(dt);
      else if (!game) updateDemo(dt);
      else if (screen === 'clear' || screen === 'over' || screen === 'win') game.update(dt);
    }

    function draw(dt) {
      scene.draw(game || demo, screen === 'paused' || (screen === 'options' && game) ? 0 : dt);
    }

    /** Everything the two 2D layers need, as plain JSON-safe data. */
    function view() {
      const g = game || demo;
      const effects = Object.entries(g.effects).map(([kind, left]) => ({ kind, frac: Math.max(0, Math.min(1, left / Game.PICKUPS[kind].time)) }));
      return {
        screen, sel, time,
        items: items(),
        inGame: !!game && (screen === 'playing' || screen === 'paused'),
        serve: !!game && screen === 'playing' && g.phase === 'serve',
        stage: g.levelIndex,
        stageName: g.level.name,
        score: g.score,
        best: save.best,
        lives: g.lives,
        effects,
        shield: g.shield,
        paddle: { x: g.paddle.x, w: g.paddle.w },
        balls: g.balls.map((b) => [b.x, b.y]),
        mode: save.mode,
        sens: save.sens,
        cleared: Array.from({ length: STAGE_COUNT }, (_, i) => !!save.cleared[i]),
      };
    }

    function suspend() {
      if (screen === 'playing') show('paused');
      held.clear();
      axis = 0;
      persist();
      sound.suspend();
    }

    return {
      receive, update, draw, view, suspend,
      resume: () => sound.unlock(),
      get screen() { return screen; },
      get game() { return game; },
    };
  }

  root.App = { create };
})(this);
