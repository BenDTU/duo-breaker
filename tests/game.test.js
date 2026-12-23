'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../web/js/game.js');
const Levels = require('../web/js/levels.js');
const Bot = require('../web/js/bot.js');

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FRAME = 1 / 60;
function run(game, seconds, each) {
  for (let i = 0; i < seconds / FRAME; i++) {
    if (each && each(game) === false) return;
    game.update(FRAME);
    game.events.length = 0;
  }
}

test('every stage is well formed', () => {
  assert.ok(Levels.STAGES.length >= 10);
  for (const [i, stage] of Levels.STAGES.entries()) {
    assert.ok(Levels.THEMES[stage.theme], stage.name);
    assert.ok(stage.rows.length <= 12, stage.name);
    const game = Game.create({ level: i });
    assert.ok(game.remaining > 10, stage.name);
  }
});

for (const [i, stage] of Levels.STAGES.entries()) {
  test(`stage ${i + 1} "${stage.name}" can be cleared`, () => {
    const rng = seeded(1000 + i);
    const game = Game.create({ level: i, rng, lives: 1000 });
    const bot = Bot.create(rng);
    for (let f = 0; f < 60 * 60 * 20 && game.phase !== 'clear'; f++) {
      bot(game, FRAME);
      game.events.length = 0;
      game.update(FRAME);
      for (const b of game.balls) {
        assert.ok(Number.isFinite(b.x + b.y), 'ball position stays finite');
        assert.ok(Math.abs(b.x) <= Game.W / 2 && b.y <= Game.H, 'ball stays inside the walls');
      }
    }
    assert.equal(game.phase, 'clear', `${game.remaining} bricks left after 20 minutes`);
    assert.equal(game.remaining, 0);
  });
}

test('ball waits on the paddle until launched', () => {
  const game = Game.create();
  game.setPaddleX(5);
  run(game, 1);
  assert.equal(game.phase, 'serve');
  assert.equal(game.balls[0].x, 5.5);
  game.action();
  run(game, 0.2);
  assert.equal(game.phase, 'play');
  assert.ok(game.balls[0].y > 2);
});

test('paddle stays inside the field', () => {
  const game = Game.create();
  game.movePaddleBy(1000);
  assert.equal(game.paddle.x, Game.W / 2 - game.paddle.w / 2);
  game.setPaddleX(-1000);
  assert.equal(game.paddle.x, -Game.W / 2 + game.paddle.w / 2);
});

test('missing the ball costs a life, then ends the game', () => {
  const game = Game.create({ lives: 2 });
  const miss = () => {
    if (game.phase === 'serve') { game.setPaddleX(0); game.action(); }
    if (game.balls[0] && game.balls[0].dy < 0) game.setPaddleX(game.balls[0].x > 0 ? -13 : 13);
  };
  run(game, 60, () => { miss(); return game.phase !== 'over'; });
  assert.equal(game.phase, 'over');
  assert.equal(game.lives, 0);
});

test('timed pickups change the paddle and expire', () => {
  const game = Game.create();
  const bot = Bot.create(seeded(1));
  game.action();
  game.applyPickup('wide');
  run(game, 1, (g) => bot(g, FRAME));
  assert.equal(game.paddle.w, Game.PADDLE_WIDTHS.wide);
  game.applyPickup('narrow');
  assert.equal(game.effects.wide, undefined, 'shrink replaces wide');
  run(game, 14, (g) => { g.drops = []; bot(g, FRAME); });
  assert.equal(game.paddle.w, Game.PADDLE_WIDTHS.normal);
});

test('multi-ball, extra life, lasers and shield', () => {
  const game = Game.create({ rng: seeded(2) });
  game.action();
  run(game, 0.1);
  game.applyPickup('multi');
  assert.equal(game.balls.length, 3);
  for (let i = 0; i < 5; i++) game.applyPickup('multi');
  assert.equal(game.balls.length, Game.MAX_BALLS);
  for (let i = 0; i < 10; i++) game.applyPickup('life');
  assert.equal(game.lives, Game.MAX_LIVES);
  game.applyPickup('laser');
  game.action();
  assert.equal(game.lasers.length, 2);
  game.applyPickup('shield');
  const ball = { x: -10, y: 0.6, dx: 0.1, dy: -0.99, stuck: null, trail: [] };
  game.balls = [ball];
  game.setPaddleX(10);
  run(game, 0.1);
  assert.equal(game.shield, false);
  assert.ok(ball.dy > 0, 'shield bounced the ball');
});

test('gift bricks always drop a helpful pickup', () => {
  for (let seed = 0; seed < 20; seed++) {
    const game = Game.create({ level: 0, rng: seeded(seed) });
    const gift = game.grid.flat().find((b) => b && b.kind === 'gift');
    game.action();
    game.balls = [{ x: gift.x, y: gift.y - 0.8, dx: 0.01, dy: 1, stuck: null, trail: [] }];
    game.grid.forEach((row, r) => { if (r > gift.row) row.fill(null); });
    run(game, 0.1);
    assert.equal(game.drops.length, 1);
    assert.ok(!Game.PICKUPS[game.drops[0].kind].bad);
  }
});

test('explosive bricks take their neighbours with them', () => {
  const game = Game.create({ level: 4, rng: seeded(3) });
  const boom = game.grid.flat().find((b) => b && b.kind === 'boom');
  const before = game.remaining;
  game.action();
  game.balls = [{ x: boom.x, y: boom.y, dx: 0, dy: 1, stuck: null, trail: [] }];
  game.effects.fire = 0.01;
  run(game, 1);
  assert.ok(before - game.remaining >= 9, `only ${before - game.remaining} bricks went`);
});
