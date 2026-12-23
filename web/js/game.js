// Pure simulation: no DOM, no rendering. World units, origin bottom-centre.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./levels.js'));
  else root.Game = factory(root.Levels);
})(this, function (Levels) {
  'use strict';

  const W = 26;
  const H = 19;
  const CELL_W = 2;
  const CELL_H = 1;
  const BRICK_TOP = H - 1.6;
  const PADDLE_Y = 1.2;
  const PADDLE_H = 0.7;
  const BALL_R = 0.36;
  const STEP = 1 / 240;
  const MAX_BALLS = 12;
  const MAX_LIVES = 6;

  const PADDLE_WIDTHS = { narrow: 2.8, normal: 4.2, wide: 6.4 };

  const PICKUPS = {
    wide:   { label: 'WIDE',   letter: 'W', weight: 14, color: [0.20, 0.52, 1.00], time: 20 },
    multi:  { label: 'MULTI',  letter: 'M', weight: 14, color: [1.00, 0.58, 0.10], time: 0 },
    laser:  { label: 'LASER',  letter: 'L', weight: 10, color: [0.93, 0.18, 0.22], time: 12 },
    catch:  { label: 'CATCH',  letter: 'C', weight: 9,  color: [0.18, 0.76, 0.32], time: 18 },
    slow:   { label: 'SLOW',   letter: 'S', weight: 10, color: [0.10, 0.76, 0.86], time: 10 },
    fire:   { label: 'FIRE',   letter: 'F', weight: 7,  color: [1.00, 0.33, 0.04], time: 8 },
    shield: { label: 'SHIELD', letter: 'B', weight: 8,  color: [0.62, 0.34, 0.95], time: 0 },
    life:   { label: '1-UP',   letter: '+', weight: 3,  color: [1.00, 0.36, 0.66], time: 0 },
    narrow: { label: 'SHRINK', letter: '-', weight: 6,  color: [0.20, 0.20, 0.24], time: 12, bad: true },
    fast:   { label: 'RUSH',   letter: '!', weight: 6,  color: [0.20, 0.20, 0.24], time: 10, bad: true },
  };

  const EXCLUSIVE = { wide: 'narrow', narrow: 'wide', slow: 'fast', fast: 'slow' };

  function makeBrick(ch, col, row) {
    if (ch === '.') return null;
    const brick = {
      col, row,
      x: -W / 2 + CELL_W * (col + 0.5),
      y: BRICK_TOP - CELL_H * (row + 0.5),
      kind: 'normal', color: 0, hp: 1, maxHp: 1, flash: 0,
    };
    if (ch >= '1' && ch <= '8') brick.color = Number(ch) - 1;
    else if (ch === 'T') { brick.kind = 'tough'; brick.hp = brick.maxHp = 2; }
    else if (ch === 'H') { brick.kind = 'heavy'; brick.hp = brick.maxHp = 3; }
    else if (ch === 'S') { brick.kind = 'steel'; brick.hp = brick.maxHp = Infinity; }
    else if (ch === 'X') { brick.kind = 'boom'; }
    else if (ch === '?') { brick.kind = 'gift'; }
    else throw new Error('Unknown brick "' + ch + '"');
    return brick;
  }

  function create(opts) {
    opts = opts || {};
    const rng = opts.rng || Math.random;
    const levelIndex = opts.level || 0;
    const level = Levels.STAGES[levelIndex];
    const grid = level.rows.map((line, row) => {
      if (line.length !== Levels.COLS) throw new Error(`Stage ${level.name}: row ${row} is ${line.length} wide`);
      return Array.from(line, (ch, col) => makeBrick(ch, col, row));
    });

    const g = {
      level, levelIndex, grid,
      lives: opts.lives === undefined ? 3 : opts.lives,
      score: opts.score || 0,
      phase: 'serve',           // serve | play | dead | clear | over
      phaseTime: 0,
      time: 0,
      remaining: 0,
      total: 0,
      combo: 0,
      ramp: 0,
      stall: 0,
      shield: false,
      effects: {},
      paddle: { x: 0, y: PADDLE_Y, w: PADDLE_WIDTHS.normal, targetW: PADDLE_WIDTHS.normal, h: PADDLE_H, vx: 0 },
      balls: [],
      drops: [],
      lasers: [],
      fuses: [],                // delayed explosions
      events: [],
      laserCooldown: 0,
      holding: false,
    };
    for (const row of grid) for (const b of row) if (b && b.kind !== 'steel') g.total++;
    g.remaining = g.total;

    let accumulator = 0;
    let lastPaddleX = 0;

    const emit = (type, data) => g.events.push(Object.assign({ type }, data));

    function newBall() {
      return { x: g.paddle.x, y: PADDLE_Y + PADDLE_H / 2 + BALL_R, dx: 0, dy: 1, stuck: { offset: 0.5, time: 0 }, trail: [] };
    }

    function serve() {
      g.phase = 'serve';
      g.phaseTime = 0;
      g.balls = [newBall()];
    }

    function clampPaddle() {
      const half = g.paddle.w / 2;
      g.paddle.x = Math.max(-W / 2 + half, Math.min(W / 2 - half, g.paddle.x));
    }

    g.movePaddleBy = (dx) => { g.paddle.x += dx; clampPaddle(); };
    g.setPaddleX = (x) => { g.paddle.x = x; clampPaddle(); };

    function speed() {
      let s = level.speed + g.ramp;
      if (g.effects.slow) s *= 0.7;
      if (g.effects.fast) s *= 1.3;
      return s;
    }
    g.ballSpeed = speed;

    function aim(ball, angle) {
      ball.dx = Math.sin(angle);
      ball.dy = Math.cos(angle);
    }

    function bounceAngle(offsetX) {
      const k = Math.max(-1, Math.min(1, offsetX / (g.paddle.w / 2 + BALL_R)));
      const english = Math.max(-0.14, Math.min(0.14, g.paddle.vx * 0.006));
      return Math.max(-1.12, Math.min(1.12, k * 1.05 + english));
    }

    function release(ball) {
      let offset = ball.stuck.offset;
      if (Math.abs(offset) < 0.25) offset = offset < 0 ? -0.25 : 0.25;
      ball.stuck = null;
      aim(ball, bounceAngle(offset));
    }

    function fireLasers() {
      if (!g.effects.laser || g.laserCooldown > 0) return;
      g.laserCooldown = 0.3;
      const y = PADDLE_Y + PADDLE_H / 2;
      for (const side of [-1, 1]) g.lasers.push({ x: g.paddle.x + side * (g.paddle.w / 2 - 0.4), y });
      emit('laser');
    }

    /** Primary button: launch, release a caught ball, or fire. */
    g.action = () => {
      if (g.phase === 'serve') {
        g.phase = 'play';
        for (const b of g.balls) if (b.stuck) release(b);
        emit('launch');
      } else if (g.phase === 'play') {
        let released = false;
        for (const b of g.balls) if (b.stuck) { release(b); released = true; }
        if (released) emit('launch');
        fireLasers();
      }
    };

    function dropPickup(x, y, forced) {
      if (g.drops.length >= 3 && !forced) return;
      let chance = 0.17;
      if (g.balls.length > 3) chance = 0.06;
      if (!forced && rng() > chance) return;
      const keys = Object.keys(PICKUPS).filter((k) => {
        if (forced && PICKUPS[k].bad) return false;
        if (k === 'life' && g.lives >= MAX_LIVES) return false;
        if (k === 'shield' && g.shield) return false;
        return true;
      });
      let roll = rng() * keys.reduce((sum, k) => sum + PICKUPS[k].weight, 0);
      let kind = keys[keys.length - 1];
      for (const k of keys) {
        roll -= PICKUPS[k].weight;
        if (roll <= 0) { kind = k; break; }
      }
      g.drops.push({ kind, x, y, age: 0 });
    }

    g.applyPickup = (kind) => {
      const info = PICKUPS[kind];
      if (kind === 'multi') {
        const extra = [];
        for (const b of g.balls) {
          if (b.stuck) release(b);
          const angle = Math.atan2(b.dx, b.dy);
          for (const spread of [-0.45, 0.45]) {
            if (g.balls.length + extra.length >= MAX_BALLS) break;
            const nb = { x: b.x, y: b.y, dx: 0, dy: 0, stuck: null, trail: [] };
            aim(nb, angle + spread);
            extra.push(nb);
          }
        }
        g.balls.push(...extra);
        if (g.phase === 'serve') g.phase = 'play';
      } else if (kind === 'life') {
        g.lives = Math.min(MAX_LIVES, g.lives + 1);
      } else if (kind === 'shield') {
        g.shield = true;
      } else {
        if (EXCLUSIVE[kind]) delete g.effects[EXCLUSIVE[kind]];
        g.effects[kind] = info.time;
      }
      g.score += info.bad ? 0 : 50;
    };

    function destroy(brick) {
      if (!g.grid[brick.row][brick.col]) return;
      g.grid[brick.row][brick.col] = null;
      g.remaining--;
      g.combo++;
      g.score += 10 * brick.maxHp * Math.min(g.combo, 8);
      emit('break', { x: brick.x, y: brick.y, kind: brick.kind, color: brick.color, combo: g.combo });
      if (brick.kind === 'boom') {
        emit('explode', { x: brick.x, y: brick.y });
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr || dc) g.fuses.push({ row: brick.row + dr, col: brick.col + dc, time: 0.09 });
          }
        }
      }
      dropPickup(brick.x, brick.y, brick.kind === 'gift');
    }

    function damage(brick, amount) {
      brick.flash = 0.12;
      if (brick.kind === 'steel') { emit('steel', { x: brick.x, y: brick.y }); return; }
      g.stall = 0;
      brick.hp -= amount;
      if (brick.hp <= 0) destroy(brick);
      else emit('hit', { x: brick.x, y: brick.y });
    }

    const cell = (row, col) => (row >= 0 && row < g.grid.length && col >= 0 && col < Levels.COLS ? g.grid[row][col] : null);

    /** Finds the brick the ball overlaps most, with the contact normal. */
    function findContact(ball) {
      const col0 = Math.floor((ball.x - BALL_R + W / 2) / CELL_W);
      const col1 = Math.floor((ball.x + BALL_R + W / 2) / CELL_W);
      const row0 = Math.floor((BRICK_TOP - ball.y - BALL_R) / CELL_H);
      const row1 = Math.floor((BRICK_TOP - ball.y + BALL_R) / CELL_H);
      let best = null;
      for (let row = row0; row <= row1; row++) {
        for (let col = col0; col <= col1; col++) {
          const brick = cell(row, col);
          if (!brick) continue;
          const px = Math.max(brick.x - CELL_W / 2, Math.min(brick.x + CELL_W / 2, ball.x));
          const py = Math.max(brick.y - CELL_H / 2, Math.min(brick.y + CELL_H / 2, ball.y));
          const d = Math.hypot(ball.x - px, ball.y - py);
          if (d < BALL_R && (!best || d < best.d)) best = { brick, d, px, py };
        }
      }
      return best;
    }

    function collideBricks(ball) {
      const c = findContact(ball);
      if (!c) return;
      const { brick, d } = c;
      if (g.effects.fire && brick.kind !== 'steel') { damage(brick, 99); return; }
      let nx = d > 1e-6 ? (ball.x - c.px) / d : -ball.dx;
      let ny = d > 1e-6 ? (ball.y - c.py) / d : -ball.dy;
      // A corner that is flush against a neighbour is really a flat face.
      if (nx && ny) {
        if (cell(brick.row, brick.col + Math.sign(nx))) nx = 0;
        else if (cell(brick.row - Math.sign(ny), brick.col)) ny = 0;
        const len = Math.hypot(nx, ny);
        if (!len) { nx = -ball.dx; ny = -ball.dy; } else { nx /= len; ny /= len; }
      }
      const dot = ball.dx * nx + ball.dy * ny;
      if (dot >= 0) return;
      ball.dx -= 2 * dot * nx;
      ball.dy -= 2 * dot * ny;
      if (d > 1e-6) {
        ball.x = c.px + nx * (BALL_R + 0.001);
        ball.y = c.py + ny * (BALL_R + 0.001);
      }
      damage(brick, 1);
    }

    function tidyDirection(ball) {
      const MIN_Y = 0.3;
      if (Math.abs(ball.dy) < MIN_Y) ball.dy = ball.dy < 0 ? -MIN_Y : MIN_Y;
      if (Math.abs(ball.dx) < 0.03) ball.dx = rng() < 0.5 ? -0.05 : 0.05;
      const len = Math.hypot(ball.dx, ball.dy);
      ball.dx /= len;
      ball.dy /= len;
    }

    /** Returns false once the ball has left the field. */
    function stepBall(ball, dt) {
      const p = g.paddle;
      if (ball.stuck) {
        ball.stuck.offset = Math.max(-p.w / 2, Math.min(p.w / 2, ball.stuck.offset));
        ball.x = p.x + ball.stuck.offset;
        ball.y = p.y + p.h / 2 + BALL_R;
        if (g.phase === 'play') {
          ball.stuck.time += dt;
          if (ball.stuck.time > 3) release(ball);
        }
        return true;
      }
      const v = speed();
      ball.x += ball.dx * v * dt;
      ball.y += ball.dy * v * dt;

      const edge = W / 2 - BALL_R;
      if (ball.x < -edge && ball.dx < 0) { ball.x = -edge; ball.dx = -ball.dx; emit('wall'); }
      if (ball.x > edge && ball.dx > 0) { ball.x = edge; ball.dx = -ball.dx; emit('wall'); }
      if (ball.y > H - BALL_R && ball.dy > 0) { ball.y = H - BALL_R; ball.dy = -ball.dy; emit('wall'); }

      collideBricks(ball);

      if (ball.dy < 0 && ball.y - BALL_R <= p.y + p.h / 2 && ball.y >= p.y - p.h / 2 &&
          Math.abs(ball.x - p.x) <= p.w / 2 + BALL_R) {
        ball.y = p.y + p.h / 2 + BALL_R;
        g.combo = 0;
        g.stall = 0;
        g.ramp = Math.min(3.5, g.ramp + 0.12);
        if (g.effects.catch) {
          ball.stuck = { offset: ball.x - p.x, time: 0 };
          emit('catch');
        } else {
          aim(ball, bounceAngle(ball.x - p.x));
          emit('paddle', { x: ball.x, y: ball.y });
        }
      }

      if (g.shield && ball.dy < 0 && ball.y - BALL_R < 0.15) {
        ball.dy = -ball.dy;
        ball.y = 0.15 + BALL_R;
        g.shield = false;
        emit('shield', { x: ball.x });
      }

      tidyDirection(ball);
      return ball.y > -1.2;
    }

    function stepLasers(dt) {
      g.lasers = g.lasers.filter((laser) => {
        laser.y += 30 * dt;
        const col = Math.floor((laser.x + W / 2) / CELL_W);
        const row = Math.floor((BRICK_TOP - laser.y) / CELL_H);
        const brick = cell(row, col);
        if (brick) { damage(brick, 1); return false; }
        return laser.y < H;
      });
    }

    function stepDrops(dt) {
      const p = g.paddle;
      const caught = [];
      g.drops = g.drops.filter((drop) => {
        drop.y -= 5.2 * dt;
        drop.age += dt;
        if (Math.abs(drop.y - p.y) < p.h / 2 + 0.4 && Math.abs(drop.x - p.x) < p.w / 2 + 0.7) {
          caught.push(drop);
          return false;
        }
        return drop.y > -1;
      });
      for (const drop of caught) {
        g.applyPickup(drop.kind);
        emit('pickup', { kind: drop.kind, x: drop.x, y: p.y });
      }
    }

    function loseLife() {
      g.lives--;
      g.effects = {};
      g.shield = false;
      g.drops = [];
      g.lasers = [];
      g.combo = 0;
      g.ramp = 0;
      g.phase = g.lives > 0 ? 'dead' : 'over';
      g.phaseTime = 0;
      emit('lose');
      if (g.phase === 'over') emit('over');
    }

    function tick(dt) {
      g.time += dt;
      g.phaseTime += dt;
      g.paddle.vx = g.paddle.vx * 0.9 + ((g.paddle.x - lastPaddleX) / dt) * 0.1;
      lastPaddleX = g.paddle.x;

      const p = g.paddle;
      p.targetW = g.effects.wide ? PADDLE_WIDTHS.wide : g.effects.narrow ? PADDLE_WIDTHS.narrow : PADDLE_WIDTHS.normal;
      p.w += Math.max(-12 * dt, Math.min(12 * dt, p.targetW - p.w));
      clampPaddle();

      for (const row of g.grid) for (const b of row) if (b && b.flash > 0) b.flash -= dt;

      if (g.phase === 'dead') {
        if (g.phaseTime > 1.1) serve();
        return;
      }
      if (g.phase === 'clear' || g.phase === 'over') return;

      if (g.phase === 'play') {
        for (const k of Object.keys(g.effects)) {
          g.effects[k] -= dt;
          if (g.effects[k] <= 0) delete g.effects[k];
        }
      }
      g.laserCooldown -= dt;
      if (g.holding) fireLasers();

      g.balls = g.balls.filter((b) => stepBall(b, dt));

      if (g.phase === 'play') {
        stepLasers(dt);
        stepDrops(dt);

        if (g.fuses.length) {
          const due = [];
          g.fuses = g.fuses.filter((f) => ((f.time -= dt) > 0 ? true : (due.push(f), false)));
          for (const f of due) {
            const b = cell(f.row, f.col);
            if (b && b.kind !== 'steel') damage(b, 99);
          }
        }

        // Nudge a ball that is stuck in a loop (usually between steel bricks).
        g.stall += dt;
        if (g.stall > 7) {
          g.stall = 0;
          for (const b of g.balls) {
            if (!b.stuck) aim(b, Math.atan2(b.dx, b.dy) + (rng() - 0.5) * 0.9);
          }
        }

        if (g.remaining <= 0) {
          g.phase = 'clear';
          g.phaseTime = 0;
          g.score += 500 * g.lives;
          g.drops = [];
          g.lasers = [];
          g.fuses = [];
          emit('clear');
        } else if (!g.balls.length) {
          loseLife();
        }
      }
    }

    g.update = (dt) => {
      accumulator += Math.min(dt, 0.05);
      while (accumulator >= STEP) {
        accumulator -= STEP;
        tick(STEP);
      }
    };

    serve();
    return g;
  }

  return {
    create, PICKUPS,
    W, H, CELL_W, CELL_H, BRICK_TOP, PADDLE_Y, BALL_R, MAX_LIVES, MAX_BALLS, PADDLE_WIDTHS,
  };
});
