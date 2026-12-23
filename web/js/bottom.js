// Bottom screen: the touchpad during play, touch menus otherwise.
// Talks to the game only through `send(message)` and the view it is given.
(function (root) {
  'use strict';
  const { Game, Levels, UI } = root;
  const { text, panel, button, hit } = UI;
  const W = 640, H = 480;
  const PAD = { x: 14, y: 130, w: 612, h: 262 };
  const PAD_INSET = 36;
  const TAP_MS = 230, TAP_SLOP = 14;

  function create(canvas, send) {
    const ctx = canvas.getContext('2d');
    let view = null;
    let targets = [];
    let steer = null;               // the finger moving the paddle
    const taps = new Map();         // extra fingers, and fingers on buttons

    const toCanvas = (e) => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    };

    const absolute = (x) => Math.max(0, Math.min(1, (x - PAD.x - PAD_INSET) / (PAD.w - 2 * PAD_INSET)));

    function release() {
      if (!steer) return;
      steer = null;
      send({ t: 'hold', on: false });
    }

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      if (!view) return;
      const [x, y] = toCanvas(e);
      const target = targets.find((r) => hit(r, x, y));
      if (target) {
        taps.set(e.pointerId, target);
      } else if (view.screen === 'playing' && hit(PAD, x, y)) {
        if (steer) {
          send({ t: 'tap' });
        } else {
          steer = { id: e.pointerId, x, startX: x, startY: y, time: e.timeStamp, moved: 0 };
          if (view.mode === 'direct') send({ t: 'abs', f: absolute(x) });
          send({ t: 'hold', on: true });
        }
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!steer || e.pointerId !== steer.id) return;
      const [x, y] = toCanvas(e);
      steer.moved = Math.max(steer.moved, Math.hypot(x - steer.startX, y - steer.startY));
      if (view.mode === 'direct') send({ t: 'abs', f: absolute(x) });
      else if (x !== steer.x) send({ t: 'drag', d: x - steer.x });
      steer.x = x;
    });

    const end = (e, cancelled) => {
      if (steer && e.pointerId === steer.id) {
        if (!cancelled && steer.moved < TAP_SLOP && e.timeStamp - steer.time < TAP_MS) send({ t: 'tap' });
        release();
      }
      const target = taps.get(e.pointerId);
      if (target) {
        taps.delete(e.pointerId);
        const [x, y] = toCanvas(e);
        if (!cancelled && hit(target, x, y)) send({ t: 'menu', id: target.id });
      }
    };
    canvas.addEventListener('pointerup', (e) => end(e, false));
    canvas.addEventListener('pointercancel', (e) => end(e, true));

    function addButton(id, rect, label, opts) {
      button(ctx, rect, label, opts);
      targets.push(Object.assign({ id }, rect));
    }

    function background() {
      const fill = ctx.createLinearGradient(0, 0, 0, H);
      fill.addColorStop(0, '#f4f7fb');
      fill.addColorStop(1, '#c3cfde');
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(120,140,170,0.08)';
      for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 2);
    }

    function statusBar(v) {
      panel(ctx, 14, 10, 260, 74);
      text(ctx, `STAGE ${v.stage + 1}`, 30, 34, 22, '#1f86d6', { weight: 900, align: 'left' });
      text(ctx, v.stageName, 30, 62, 17, '#4a5668', { align: 'left', maxWidth: 232 });
      panel(ctx, 284, 10, 180, 74);
      text(ctx, 'SCORE', 374, 30, 14, '#7b8aa0', { weight: 900 });
      text(ctx, String(v.score), 374, 58, 28, '#2c3a4e', { weight: 900, maxWidth: 164 });
      panel(ctx, 474, 10, 152, 74);
      text(ctx, 'LIVES', 550, 30, 14, '#7b8aa0', { weight: 900 });
      for (let i = 0; i < v.lives; i++) UI.paddleIcon(ctx, 486 + (i % 3) * 46, 52 + Math.floor(i / 3) * 16, 38);

      const effects = v.shield ? v.effects.concat({ kind: 'shield', frac: 1 }) : v.effects;
      const width = Math.min(120, 608 / Math.max(1, effects.length) - 6);
      effects.forEach((effect, i) => UI.effectChip(ctx, 16 + i * (width + 6), 96, width, effect));
    }

    function touchpad(v) {
      ctx.save();
      const fill = ctx.createLinearGradient(0, PAD.y, 0, PAD.y + PAD.h);
      fill.addColorStop(0, '#16284a');
      fill.addColorStop(1, '#27487a');
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(PAD.x, PAD.y, PAD.w, PAD.h, 22);
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = 'rgba(150,200,255,0.10)';
      ctx.lineWidth = 1;
      for (let x = PAD.x; x < PAD.x + PAD.w; x += 34) { ctx.beginPath(); ctx.moveTo(x, PAD.y); ctx.lineTo(x, PAD.y + PAD.h); ctx.stroke(); }
      for (let y = PAD.y; y < PAD.y + PAD.h; y += 34) { ctx.beginPath(); ctx.moveTo(PAD.x, y); ctx.lineTo(PAD.x + PAD.w, y); ctx.stroke(); }

      // A radar of the field: ball positions and where the paddle is.
      const usable = PAD.w - 2 * PAD_INSET;
      const sx = (x) => PAD.x + PAD_INSET + ((x + Game.W / 2) / Game.W) * usable;
      const sy = (y) => PAD.y + PAD.h - 40 - (y / Game.H) * (PAD.h - 60);
      const pw = (v.paddle.w / Game.W) * usable;
      for (const [x, y] of v.balls) {
        ctx.strokeStyle = 'rgba(160,215,255,0.30)';
        ctx.beginPath(); ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x), PAD.y + PAD.h - 30); ctx.stroke();
        ctx.fillStyle = '#eaf6ff';
        ctx.beginPath(); ctx.arc(sx(x), sy(y), 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowColor = '#3fd0ff';
      ctx.shadowBlur = 16;
      UI.paddleIcon(ctx, sx(v.paddle.x) - pw / 2, PAD.y + PAD.h - 26, pw, 16);
      ctx.restore();

      ctx.lineWidth = 3;
      ctx.strokeStyle = steer ? '#2fc0ff' : '#8fb4d6';
      ctx.beginPath();
      ctx.roundRect(PAD.x, PAD.y, PAD.w, PAD.h, 22);
      ctx.stroke();
      if (v.serve) {
        text(ctx, v.mode === 'direct' ? 'Touch to aim · tap to launch' : 'Slide to move · tap to launch', W / 2, PAD.y + 30, 19, 'rgba(225,240,255,0.85)');
      }
    }

    function playing(v) {
      statusBar(v);
      touchpad(v);
      addButton('pause', { x: 14, y: 404, w: 196, h: 62 }, 'Pause', { size: 24 });
      addButton('mode', { x: 222, y: 404, w: 196, h: 62 }, v.mode === 'direct' ? 'Direct' : 'Trackpad', { size: 22 });
      addButton('sens', { x: 430, y: 404, w: 196, h: 62 }, v.mode === 'direct' ? '1 : 1' : `Speed ${v.sens}×`, { size: 22 });
    }

    function menu(v) {
      const titles = {
        title: 'DUO BREAKER', options: 'Options', help: 'How to Play', paused: 'Paused',
        clear: 'Stage Clear!', over: 'Game Over', win: 'You did it!',
      };
      text(ctx, titles[v.screen] || '', W / 2, 50, 38, '#1f86d6', { weight: 900, outline: '#fff', outlineWidth: 8 });
      const h = v.items.length > 4 ? 60 : 68;
      const gap = 14;
      const total = v.items.length * (h + gap) - gap;
      const top = Math.max(96, 100 + (360 - total) / 2);
      v.items.forEach((item, i) => {
        addButton(item.id, { x: 110, y: top + i * (h + gap), w: 420, h }, item.label, { selected: i === v.sel, size: 25 });
      });
    }

    function select(v) {
      text(ctx, 'Choose a Stage', W / 2, 36, 30, '#1f86d6', { weight: 900, outline: '#fff', outlineWidth: 6 });
      Levels.STAGES.forEach((stage, i) => {
        const rect = { x: 16 + (i % 4) * 154, y: 66 + Math.floor(i / 4) * 114, w: 146, h: 104 };
        UI.stageTile(ctx, rect, i, { selected: v.sel === i, cleared: v.cleared[i] });
        targets.push(Object.assign({ id: 'stage:' + i }, rect));
      });
      addButton('back', { x: 210, y: 412, w: 220, h: 56 }, 'Back', { selected: v.sel === Levels.STAGES.length });
    }

    function draw(v) {
      view = v;
      if (v.screen !== 'playing') release();
      targets = [];
      background();
      if (v.screen === 'playing') playing(v);
      else if (v.screen === 'select') select(v);
      else menu(v);
    }

    return { draw };
  }

  root.BottomScreen = { create };
})(this);
