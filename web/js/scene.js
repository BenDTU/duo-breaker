// Draws a game world with the renderer: bricks, paddle, balls, pickups, effects.
(function (root) {
  'use strict';
  const { Game, Levels, Renderer } = root;

  const FONT = '"Rounded", system-ui, sans-serif';

  const BRICK_COLORS = [
    [0.95, 0.20, 0.25], [1.00, 0.52, 0.08], [1.00, 0.82, 0.10], [0.28, 0.80, 0.25],
    [0.08, 0.76, 0.85], [0.20, 0.42, 0.98], [0.66, 0.30, 0.92], [0.94, 0.94, 0.98],
  ];
  const KIND_COLORS = {
    tough: [0.66, 0.72, 0.82], heavy: [0.95, 0.66, 0.22], steel: [0.42, 0.45, 0.54],
    boom: [0.16, 0.13, 0.16], gift: [1.00, 0.46, 0.76],
  };

  function create(canvas) {
    const r = Renderer.create(canvas);
    const meshes = {
      brick: r.roundedBox(1.9, 0.9, 0.8, 0.22, 4),
      stud: r.roundedBox(0.32, 0.32, 0.2, 0.1, 3),
      ball: r.sphere(Game.BALL_R, 24, 16),
      shard: r.roundedBox(0.34, 0.24, 0.24, 0.07, 2),
      capsule: r.roundedBox(1.7, 0.86, 0.86, 0.43, 6),
      post: r.roundedBox(0.5, Game.H + 0.6, 0.8, 0.25, 4),
      beam: r.roundedBox(Game.W + 1.1, 0.5, 0.8, 0.25, 4),
      knob: r.sphere(0.46, 20, 14),
      bolt: r.roundedBox(0.16, 0.8, 0.16, 0.08, 2),
    };
    const paddleCache = new Map();
    const labels = {};
    let particles = [];
    let trails = new WeakMap();
    let shake = 0;
    let time = 0;

    r.setCamera({ minX: -13.6, maxX: 13.6, minY: -0.1, maxY: Game.H + 0.55, minZ: -0.5, maxZ: 0.5 }, 0.27, 0.56);

    function paddleMeshes(width) {
      const key = Math.round(width * 10);
      if (!paddleCache.has(key)) {
        const w = key / 10;
        paddleCache.set(key, {
          body: r.roundedBox(w - 0.5, 0.66, 0.72, 0.3, 5),
          cap: r.roundedBox(0.8, 0.8, 0.86, 0.38, 5),
          stripe: r.roundedBox(w - 1.7, 0.16, 0.1, 0.05, 2),
        });
      }
      return paddleCache.get(key);
    }

    function label(kind) {
      if (!labels[kind]) {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const x = c.getContext('2d');
        x.font = `900 52px ${FONT}`;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.lineJoin = 'round';
        x.lineWidth = 9;
        x.strokeStyle = Game.PICKUPS[kind].bad ? '#c01828' : 'rgba(20,20,50,0.55)';
        x.fillStyle = '#fff';
        x.strokeText(Game.PICKUPS[kind].letter, 32, 35);
        x.fillText(Game.PICKUPS[kind].letter, 32, 35);
        labels[kind] = r.texture(c);
      }
      return labels[kind];
    }

    function burst(x, y, color, count, power) {
      for (let i = 0; i < count && particles.length < 260; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = power * (0.35 + Math.random() * 0.65);
        particles.push({
          x: x + (Math.random() - 0.5) * 1.4, y: y + (Math.random() - 0.5) * 0.6, z: 0.2,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 2 + Math.random() * 6,
          spin: (Math.random() - 0.5) * 14, rot: Math.random() * 6,
          life: 0.55 + Math.random() * 0.4, age: 0, color,
        });
      }
    }

    function brickColor(b) {
      return b.kind === 'normal' ? BRICK_COLORS[b.color] : KIND_COLORS[b.kind];
    }

    function react(events) {
      for (const e of events) {
        if (e.type === 'break') {
          burst(e.x, e.y, e.kind === 'normal' ? BRICK_COLORS[e.color] : KIND_COLORS[e.kind], 7, 7);
        } else if (e.type === 'explode') {
          burst(e.x, e.y, [1.0, 0.6, 0.1], 26, 12);
          shake = Math.max(shake, 0.35);
        } else if (e.type === 'lose') {
          shake = 0.4;
        } else if (e.type === 'pickup') {
          burst(e.x, e.y + 0.5, Game.PICKUPS[e.kind].color, 10, 6);
        } else if (e.type === 'shield') {
          burst(e.x, 0.2, [0.7, 0.5, 1.0], 16, 8);
        }
      }
    }

    function drawBrick(b, t) {
      const color = brickColor(b);
      const pop = b.flash > 0 ? b.flash / 0.12 : 0;
      const o = {
        x: b.x, y: b.y, z: pop * 0.25, color, scale: [1 + pop * 0.04, 1 + pop * 0.08, 1],
        emissive: pop * 0.55,
      };
      if (b.kind === 'steel') { o.metal = 1; o.gloss = 1.1; }
      if (b.kind === 'tough' || b.kind === 'heavy') {
        o.metal = 0.6;
        o.crack = b.maxHp - b.hp;
      }
      r.draw(meshes.brick, o);
      if (b.kind === 'boom') {
        const glow = 0.5 + 0.5 * Math.sin(t * 5 + b.x);
        r.draw(meshes.stud, { x: b.x, y: b.y, z: 0.42, color: [1.0, 0.45 + glow * 0.3, 0.05], emissive: 0.6 + glow * 0.4 });
      } else if (b.kind === 'gift') {
        r.draw(meshes.stud, { x: b.x, y: b.y, z: 0.42, color: [1, 1, 1], rot: [0, 0, t * 1.5], emissive: 0.25 });
      } else if (b.kind === 'steel') {
        for (const dx of [-0.62, 0.62]) {
          r.draw(meshes.stud, { x: b.x + dx, y: b.y, z: 0.36, color: [0.7, 0.73, 0.8], metal: 1, scale: [0.7, 0.7, 0.7] });
        }
      }
    }

    function draw(game, dt) {
      time += dt;
      const themeName = game.level.theme;
      r.begin(Levels.THEMES[themeName], time, themeName === 'night' ? 1 : 0);
      shake = Math.max(0, shake - dt);
      const jx = shake ? Math.sin(time * 71) * shake * 0.35 : 0;
      const jy = shake ? Math.cos(time * 93) * shake * 0.35 : 0;
      const p = game.paddle;
      const bricks = [];
      for (const row of game.grid) for (const b of row) if (b) bricks.push(b);

      // Backboard and soft shadows.
      r.mode('backdrop');
      r.quad(3, jx, Game.H / 2, -0.8, Game.W, Game.H, [0.02, 0.04, 0.14], 0.55);
      const shadow = [0.0, 0.0, 0.06];
      for (const b of bricks) r.quad(2, b.x + 0.38 + jx, b.y - 0.45 + jy, -0.78, 2.25, 1.25, shadow, 0.34);
      r.quad(2, p.x + 0.38, p.y - 0.45, -0.78, p.w + 0.4, 1.1, shadow, 0.34);
      for (const b of game.balls) r.quad(1, b.x + 0.45, b.y - 0.55, -0.77, 1.3, 1.3, shadow, 0.6);
      for (const d of game.drops) r.quad(1, d.x + 0.45, d.y - 0.55, -0.77, 2.2, 1.4, shadow, 0.5);

      r.mode('opaque');
      // Cabinet walls.
      const wall = { color: [0.62, 0.72, 0.90], metal: 0.8 };
      for (const side of [-1, 1]) {
        r.draw(meshes.post, Object.assign({ x: side * (Game.W / 2 + 0.3) + jx, y: Game.H / 2 - 0.2 + jy }, wall));
        r.draw(meshes.knob, { x: side * (Game.W / 2 + 0.3) + jx, y: Game.H + 0.25 + jy, color: [0.20, 0.62, 1.0], emissive: 0.15 });
      }
      r.draw(meshes.beam, Object.assign({ x: jx, y: Game.H + 0.25 + jy }, wall));

      for (const b of bricks) drawBrick(Object.assign(Object.create(b), { x: b.x + jx, y: b.y + jy }), time);

      // Paddle.
      if (game.phase !== 'dead' && game.phase !== 'over') {
        const pm = paddleMeshes(p.w);
        const capColor = game.effects.laser ? [0.95, 0.18, 0.22] : game.effects.catch ? [0.18, 0.80, 0.35] : [0.10, 0.55, 1.0];
        r.draw(pm.body, { x: p.x, y: p.y, color: [0.92, 0.94, 1.0], metal: 0.25 });
        for (const side of [-1, 1]) {
          r.draw(pm.cap, { x: p.x + side * (p.w / 2 - 0.4), y: p.y, color: capColor, emissive: 0.1 });
          if (game.effects.laser) {
            r.draw(meshes.bolt, { x: p.x + side * (p.w / 2 - 0.4), y: p.y + 0.45, color: [0.8, 0.84, 0.9], metal: 1 });
          }
        }
        r.draw(pm.stripe, { x: p.x, y: p.y, z: 0.37, color: capColor, emissive: 0.55 + 0.25 * Math.sin(time * 4) });
      }

      const fire = !!game.effects.fire;
      for (const b of game.balls) {
        r.draw(meshes.ball, {
          x: b.x + jx, y: b.y + jy, color: fire ? [1.0, 0.45, 0.05] : [0.90, 0.93, 1.0],
          metal: fire ? 0 : 0.45, emissive: fire ? 0.55 : 0.08, gloss: 1.2,
        });
      }

      for (const laser of game.lasers) r.draw(meshes.bolt, { x: laser.x, y: laser.y, color: [1.0, 0.35, 0.3], emissive: 1 });

      for (const d of game.drops) {
        const info = Game.PICKUPS[d.kind];
        r.draw(meshes.capsule, { x: d.x, y: d.y, z: 0.45, color: info.color, rot: [d.age * 5, 0, 0], emissive: 0.12 });
        for (const side of [-0.55, 0.55]) {
          r.draw(meshes.capsule, {
            x: d.x + side, y: d.y, z: 0.45, color: info.bad ? [0.9, 0.15, 0.2] : [0.93, 0.95, 1.0],
            scale: [0.22, 1.05, 1.05], metal: 0.5,
          });
        }
      }

      // Shards.
      particles = particles.filter((q) => (q.age += dt) < q.life);
      for (const q of particles) {
        q.vy -= 22 * dt; q.vz -= 14 * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.spin * dt;
        const s = 1 - (q.age / q.life) * 0.7;
        r.draw(meshes.shard, { x: q.x, y: q.y, z: q.z, color: q.color, rot: [q.rot, q.rot * 0.7, q.rot * 0.4], scale: [s, s, s], emissive: 0.2 });
      }

      // Labels sit in front of their spinning capsules.
      r.mode('alpha');
      for (const d of game.drops) r.quad(4, d.x, d.y, 1.0, 0.95, 0.95, [1, 1, 1], 1, label(d.kind));

      // Glows.
      r.mode('add');
      for (const b of game.balls) {
        let trail = trails.get(b);
        if (!trail) trails.set(b, (trail = []));
        trail.unshift([b.x, b.y]);
        if (trail.length > 14) trail.pop();
        const tint = fire ? [1.0, 0.4, 0.05] : [0.55, 0.75, 1.0];
        for (let i = 1; i < trail.length; i++) {
          const k = 1 - i / trail.length;
          const size = (fire ? 1.5 : 0.85) * (0.4 + 0.6 * k);
          r.quad(1, trail[i][0] + jx, trail[i][1] + jy, 0, size, size, tint, (fire ? 0.6 : 0.32) * k);
        }
        r.quad(1, b.x + jx, b.y + jy, 0.45, fire ? 2.6 : 1.7, fire ? 2.6 : 1.7, tint, fire ? 0.8 : 0.35);
      }
      for (const b of bricks) {
        if (b.kind === 'boom') r.quad(1, b.x + jx, b.y + jy, 0.6, 1.5, 1.5, [1.0, 0.45, 0.05], 0.22 + 0.15 * Math.sin(time * 5 + b.x));
      }
      for (const laser of game.lasers) r.quad(1, laser.x, laser.y, 0.2, 1.0, 1.8, [1.0, 0.25, 0.2], 0.7);
      for (const d of game.drops) r.quad(1, d.x, d.y, 0.3, 3.2, 2.2, Game.PICKUPS[d.kind].color, 0.35);
      if (game.shield) {
        r.quad(0, 0, 0.12, 0.2, Game.W, 0.14, [0.75, 0.55, 1.0], 0.85);
        r.quad(0, 0, 0.12, 0.15, Game.W, 0.55, [0.6, 0.35, 1.0], 0.25 + 0.1 * Math.sin(time * 6));
      }
    }

    function reset() { particles = []; trails = new WeakMap(); shake = 0; }

    return { draw, react, reset, project: r.project };
  }

  root.Scene = { create, BRICK_COLORS, KIND_COLORS, FONT };
})(this);
