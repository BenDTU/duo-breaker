// Top-screen overlay: side panels during play, and the menus.
(function (root) {
  'use strict';
  const { Game, Levels, UI } = root;
  const { text, panel, button } = UI;
  const W = 960, H = 540;

  function create(canvas, scene) {
    const ctx = canvas.getContext('2d');
    let targets = [];
    let popups = [];

    function popup(kind, x, y) {
      const [px, py] = scene.project([x, y + 1.2, 0.5]);
      popups.push({ kind, x: px, y: py, age: 0 });
    }

    function sidePanels(v) {
      panel(ctx, 6, 12, 102, 76);
      text(ctx, 'SCORE', 57, 32, 14, '#7b8aa0', { weight: 900 });
      text(ctx, String(v.score), 57, 62, 26, '#2c3a4e', { weight: 900, maxWidth: 92 });

      panel(ctx, 6, 98, 102, 56);
      text(ctx, 'BEST', 57, 113, 12, '#7b8aa0', { weight: 900 });
      text(ctx, String(v.best), 57, 137, 18, '#2c3a4e', { maxWidth: 92 });

      panel(ctx, 6, 164, 102, 84);
      text(ctx, 'LIVES', 57, 182, 13, '#7b8aa0', { weight: 900 });
      for (let i = 0; i < v.lives; i++) UI.paddleIcon(ctx, 15 + (i % 2) * 45, 204 + Math.floor(i / 2) * 14, 39);

      panel(ctx, 852, 12, 102, 94);
      text(ctx, 'STAGE', 903, 32, 14, '#7b8aa0', { weight: 900 });
      text(ctx, String(v.stage + 1), 903, 64, 32, '#1f86d6', { weight: 900 });
      text(ctx, v.stageName, 903, 90, 12, '#4a5668', { maxWidth: 92 });

      v.effects.forEach((effect, i) => UI.effectChip(ctx, 856, 118 + i * 28, 94, effect));
      if (v.shield) UI.effectChip(ctx, 856, 118 + v.effects.length * 28, 94, { kind: 'shield', frac: 1 });
    }

    function logo(y, time) {
      const bob = Math.sin(time * 1.6) * 4;
      ctx.save();
      ctx.translate(W / 2, y + bob);
      for (const [word, dy, colors] of [['DUO', -40, ['#fff6b0', '#ff9d14']], ['BREAKER', 36, ['#e4f8ff', '#1c9bff']]]) {
        const fill = ctx.createLinearGradient(0, dy - 34, 0, dy + 34);
        fill.addColorStop(0, colors[0]);
        fill.addColorStop(1, colors[1]);
        text(ctx, word, 0, dy + 7, 86, 'rgba(0,10,50,0.45)', { weight: 900 });
        text(ctx, word, 0, dy, 86, fill, { weight: 900, outline: '#10285a', outlineWidth: 12 });
      }
      ctx.restore();
    }

    function column(v, x, y, w, h, gap) {
      v.items.forEach((item, i) => {
        const rect = { x, y: y + i * (h + gap), w, h };
        button(ctx, rect, item.label, { selected: i === v.sel });
        targets.push(Object.assign({ id: item.id }, rect));
      });
    }

    function scrim(alpha) {
      ctx.fillStyle = `rgba(4,8,28,${alpha})`;
      ctx.fillRect(0, 0, W, H);
    }

    function heading(label, y) {
      text(ctx, label, W / 2, y, 52, '#fff', { weight: 900, outline: '#14336b', outlineWidth: 10 });
    }

    const menus = {
      title(v) {
        scrim(0.28);
        logo(130, v.time);
        column(v, W / 2 - 150, 248, 300, 52, 12);
      },
      options(v) {
        scrim(0.45);
        heading('Options', 90);
        column(v, W / 2 - 180, 150, 360, 52, 14);
      },
      help(v) {
        scrim(0.45);
        heading('How to Play', 66);
        panel(ctx, 160, 112, 640, 320);
        const lines = [
          ['Touchpad', 'slide to move · tap to launch and fire'],
          ['', 'tap with a second finger while steering'],
          ['Stick', 'move · hold R1 to dash, L1 for fine control'],
          ['D-pad', 'move'],
          ['A / B / X / Y', 'launch · release · fire lasers'],
          ['Start', 'pause'],
          ['Capsules', 'catch the colours, dodge the dark ones'],
          ['Steel', 'cannot be broken'],
        ];
        lines.forEach(([k, d], i) => {
          text(ctx, k, 310, 142 + i * 36, 19, '#1f86d6', { weight: 900, align: 'right' });
          text(ctx, d, 328, 142 + i * 36, 19, '#3a4658', { align: 'left', maxWidth: 456 });
        });
        column(v, W / 2 - 90, 454, 180, 50, 0);
      },
      select(v) {
        scrim(0.45);
        heading('Choose a Stage', 56);
        Levels.STAGES.forEach((stage, i) => {
          const rect = { x: 136 + (i % 4) * 176, y: 100 + Math.floor(i / 4) * 118, w: 160, h: 104 };
          UI.stageTile(ctx, rect, i, { selected: v.sel === i, cleared: v.cleared[i] });
          targets.push(Object.assign({ id: 'stage:' + i }, rect));
        });
        const name = Levels.STAGES[v.sel] ? Levels.STAGES[v.sel].name : '';
        text(ctx, name, W / 2, 462, 22, '#fff', { outline: '#14336b', outlineWidth: 5 });
        const rect = { x: W / 2 - 80, y: 482, w: 160, h: 46 };
        button(ctx, rect, 'Back', { selected: v.sel === Levels.STAGES.length });
        targets.push(Object.assign({ id: 'back' }, rect));
      },
      paused(v) {
        scrim(0.5);
        heading('Paused', 110);
        column(v, W / 2 - 150, 168, 300, 54, 14);
      },
      clear(v) {
        scrim(0.35);
        heading('Stage Clear!', 170);
        text(ctx, `Score ${v.score}`, W / 2, 230, 28, '#fff', { outline: '#14336b' });
        column(v, W / 2 - 150, 280, 300, 56, 14);
      },
      over(v) {
        scrim(0.55);
        heading('Game Over', 170);
        text(ctx, `Score ${v.score}`, W / 2, 230, 28, '#fff', { outline: '#14336b' });
        column(v, W / 2 - 150, 280, 300, 56, 14);
      },
      win(v) {
        scrim(0.4);
        heading('All Stages Cleared!', 160);
        text(ctx, `Final score ${v.score}`, W / 2, 228, 30, '#fff', { outline: '#14336b' });
        column(v, W / 2 - 150, 290, 300, 56, 14);
      },
    };

    function draw(v, dt) {
      ctx.clearRect(0, 0, W, H);
      targets = [];
      if (v.inGame) sidePanels(v);

      popups = popups.filter((p) => (p.age += dt) < 1);
      for (const p of popups) {
        const info = Game.PICKUPS[p.kind];
        ctx.globalAlpha = Math.min(1, (1 - p.age) * 2.5);
        text(ctx, info.label, p.x, p.y - p.age * 40, 24, '#fff', { weight: 900, outline: info.bad ? '#b01828' : UI.rgb(info.color, 0.7) });
        ctx.globalAlpha = 1;
      }

      if (menus[v.screen]) menus[v.screen](v);
      else if (v.serve) {
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(v.time * 5);
        text(ctx, 'Tap or press A to launch', W / 2, 404, 22, '#fff', { outline: '#14336b', outlineWidth: 5 });
        ctx.globalAlpha = 1;
      }
    }

    /** Menu item under a canvas position, for mouse and single-screen touch. */
    function itemAt(x, y) {
      const t = targets.find((r) => UI.hit(r, x, y));
      return t ? t.id : null;
    }

    return { draw, popup, itemAt, reset: () => { popups = []; } };
  }

  root.Hud = { create };
})(this);
