// Boot. Three roles:
//   top / bottom  one screen each, inside the Android wrapper
//   single        both screens stacked, for a browser or a one-screen device
(function (root) {
  'use strict';
  const { Scene, Hud, Sound, App, BottomScreen } = root;
  const native = root.NativeBridge || null;
  const role = new URLSearchParams(root.location.search).get('role') || 'single';
  document.body.className = 'role-' + role + (native ? ' native' : '');

  const $ = (id) => document.getElementById(id);
  const fontsReady = Promise.all([
    document.fonts.load('700 20px Rounded'),
    document.fonts.load('900 20px Rounded'),
  ]).catch(() => {});

  function bootBottom() {
    const screen = BottomScreen.create($('bottom'), (m) => native.send(JSON.stringify(m)));
    let last = '', frames = 0;
    const frame = () => {
      const state = native.state();
      // Menus rarely change, so only repaint when something did (or 10x a second).
      if (state && (state !== last || ++frames >= 12)) {
        last = state;
        frames = 0;
        screen.draw(JSON.parse(state));
      }
      root.requestAnimationFrame(frame);
    };
    root.requestAnimationFrame(frame);
  }

  function bootGame() {
    const sound = Sound.create();
    const scene = Scene.create($('scene'));
    const hud = Hud.create($('hud'), scene);
    const vibrate = (ms) => {
      if (native) native.vibrate(ms);
      else if (root.navigator.vibrate && root.navigator.userActivation?.hasBeenActive) root.navigator.vibrate(ms);
    };
    const app = App.create({ scene, hud, sound, vibrate });
    let bottom = null, stacked = false;
    // The native wrapper can switch layouts if the second screen comes or goes.
    function setLayout(next) {
      stacked = next === 'single';
      document.body.className = 'role-' + next + (native ? ' native' : '');
      if (stacked && !bottom) bottom = BottomScreen.create($('bottom'), app.receive);
    }
    setLayout(role);
    if (native) sound.unlock();
    else browserInput(app, hud, sound);

    let last = null;
    const frame = (now) => {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      if (native) {
        for (const m of JSON.parse(native.poll())) {
          if (m.t === 'layout') setLayout(m.role);
          else app.receive(m);
        }
      } else {
        pollGamepads(app);
      }
      app.update(dt);
      app.draw(dt);
      const view = app.view();
      hud.draw(view, dt);
      if (stacked) bottom.draw(view);
      else if (native) native.publish(JSON.stringify(Object.assign(view, { time: 0 })));
      root.requestAnimationFrame(frame);
    };
    root.requestAnimationFrame(frame);
    root.duo = app;
  }

  // ---- desktop / mobile browser input ------------------------------------

  const KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down', Space: 'a', Enter: 'a', Escape: 'back', Backspace: 'back',
    KeyP: 'start', ShiftLeft: 'r1', ShiftRight: 'r1', KeyZ: 'l1',
  };

  function browserInput(app, hud, sound) {
    for (const type of ['keydown', 'keyup']) {
      root.addEventListener(type, (e) => {
        const k = KEYS[e.code];
        if (!k) return;
        e.preventDefault();
        if (!e.repeat) app.receive({ t: 'key', k, down: type === 'keydown' });
      });
    }
    const top = $('hud');
    const at = (e) => {
      const r = top.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 960, ((e.clientY - r.top) / r.height) * 540];
    };
    top.addEventListener('pointerdown', (e) => {
      sound.unlock();
      const [x, y] = at(e);
      const id = hud.itemAt(x, y);
      if (id) app.receive({ t: 'menu', id });
      else app.receive({ t: 'tap' });
    });
    top.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && app.screen === 'playing') {
        app.receive({ t: 'abs', f: Math.max(0, Math.min(1, (at(e)[0] - 160) / 640)) });
      }
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) app.suspend(); });
  }

  const BUTTONS = ['a', 'b', 'x', 'y', 'l1', 'r1', null, null, null, 'start', null, null, 'up', 'down', 'left', 'right'];
  const padState = {};
  let padAxis = '0,0';

  function pollGamepads(app) {
    let pad;
    try {
      pad = [...(root.navigator.getGamepads?.() || [])].find(Boolean);
    } catch (_) {
      return; // Some embedding frames forbid the Gamepad API.
    }
    if (!pad) return;
    BUTTONS.forEach((k, i) => {
      const down = !!pad.buttons[i]?.pressed;
      if (k && down !== !!padState[k]) {
        padState[k] = down;
        app.receive({ t: 'key', k, down });
      }
    });
    const x = pad.axes[0] || 0, y = pad.axes[1] || 0;
    const key = `${x.toFixed(2)},${y.toFixed(2)}`;
    if (key !== padAxis) {
      padAxis = key;
      app.receive({ t: 'axis', x, y });
    }
  }

  fontsReady.then(role === 'bottom' ? bootBottom : bootGame);
})(this);
