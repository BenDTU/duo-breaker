// Shared 2D drawing: glossy console-era panels and buttons.
(function (root) {
  'use strict';
  const { Game, Levels, Scene } = root;
  const FONT = Scene.FONT;

  const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.min(255, Math.round(v * 255 * k))).join(',')})`;

  function text(ctx, str, x, y, size, color, opts = {}) {
    ctx.font = `${opts.weight || 700} ${size}px ${FONT}`;
    ctx.textAlign = opts.align || 'center';
    ctx.textBaseline = 'middle';
    if (opts.outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = opts.outlineWidth || 6;
      ctx.strokeStyle = opts.outline;
      ctx.strokeText(str, x, y, opts.maxWidth);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y, opts.maxWidth);
  }

  function panel(ctx, x, y, w, h, opts = {}) {
    const radius = Math.min(opts.radius || 16, h / 2);
    ctx.save();
    ctx.shadowColor = opts.glow || 'rgba(0,10,40,0.35)';
    ctx.shadowBlur = opts.glow ? 18 : 10;
    ctx.shadowOffsetY = opts.glow ? 0 : 4;
    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, opts.top || 'rgba(255,255,255,0.96)');
    fill.addColorStop(1, opts.bottom || 'rgba(214,224,236,0.96)');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = opts.lineWidth || 2.5;
    ctx.strokeStyle = opts.border || '#9fc6e6';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.stroke();
    // Gloss over the upper half.
    const gloss = ctx.createLinearGradient(0, y, 0, y + h * 0.5);
    gloss.addColorStop(0, 'rgba(255,255,255,0.75)');
    gloss.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = gloss;
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 3, w - 8, h * 0.42, Math.max(2, radius - 4));
    ctx.fill();
  }

  function button(ctx, rect, label, opts = {}) {
    const { x, y, w, h } = rect;
    const selected = opts.selected;
    panel(ctx, x, y, w, h, {
      radius: h / 2,
      border: selected ? '#1fa8ff' : '#b4c4d6',
      lineWidth: selected ? 4 : 2.5,
      glow: selected ? 'rgba(40,190,255,0.95)' : null,
      top: selected ? '#ffffff' : 'rgba(252,253,255,0.95)',
      bottom: selected ? '#cdeeff' : 'rgba(208,218,230,0.95)',
    });
    text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || Math.round(h * 0.42), selected ? '#0b6fb8' : '#4a5668', { maxWidth: w - 20 });
  }

  function brickFill(ch) {
    if (ch >= '1' && ch <= '8') return rgb(Scene.BRICK_COLORS[Number(ch) - 1]);
    const kind = { T: 'tough', H: 'heavy', S: 'steel', X: 'boom', '?': 'gift' }[ch];
    return kind ? rgb(Scene.KIND_COLORS[kind]) : null;
  }

  /** A stage thumbnail with its number; used by the stage picker. */
  function stageTile(ctx, rect, index, opts) {
    const { x, y, w, h } = rect;
    const stage = Levels.STAGES[index];
    const theme = Levels.THEMES[stage.theme];
    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, rgb(theme[0]));
    fill.addColorStop(1, rgb(theme[1], 0.8));
    ctx.save();
    if (opts.selected) { ctx.shadowColor = 'rgba(40,200,255,1)'; ctx.shadowBlur = 20; }
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.restore();
    const cw = (w - 16) / Levels.COLS;
    const ch = Math.min(cw * 0.55, (h - 28) / 10);
    const ox = x + 8, oy = y + 6 + ((h - 28) - ch * stage.rows.length) / 2;
    stage.rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const colour = brickFill(row[c]);
        if (!colour) continue;
        ctx.fillStyle = colour;
        ctx.fillRect(ox + c * cw + 0.5, oy + r * ch + 0.5, cw - 1, ch - 1);
      }
    });
    ctx.lineWidth = opts.selected ? 4 : 2;
    ctx.strokeStyle = opts.selected ? '#fff' : 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.stroke();
    text(ctx, `${index + 1}${opts.cleared ? '  ★' : ''}`, x + w / 2, y + h - 12, 17, '#fff', { weight: 900, outline: 'rgba(0,0,30,0.6)', outlineWidth: 4 });
  }

  /** A tiny paddle, for the lives counter and the radar. */
  function paddleIcon(ctx, x, y, w, h = 9) {
    const cap = Math.min(w * 0.2, h * 1.4);
    ctx.fillStyle = '#8494b2';
    ctx.beginPath();
    ctx.roundRect(x, y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = '#1e8fff';
    for (const dx of [0, w - cap]) {
      ctx.beginPath();
      ctx.roundRect(x + dx, y - h / 2, cap, h, Math.min(cap, h) / 2);
      ctx.fill();
    }
  }

  function effectChip(ctx, x, y, w, effect) {
    const info = Game.PICKUPS[effect.kind];
    const h = 22;
    ctx.fillStyle = 'rgba(30,40,60,0.18)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 11);
    ctx.fill();
    ctx.fillStyle = info.bad ? '#c22a3a' : rgb(info.color);
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * effect.frac), h, 11);
    ctx.fill();
    text(ctx, info.label, x + w / 2, y + h / 2 + 1, 13, '#fff', { weight: 900, outline: 'rgba(0,0,30,0.45)', outlineWidth: 3 });
  }

  const hit = (rect, x, y) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;

  root.UI = { text, panel, button, stageTile, paddleIcon, effectChip, rgb, hit };
})(this);
