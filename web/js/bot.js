// A simple autoplayer: drives the attract mode behind the title screen and the tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Bot = factory();
})(this, function () {
  'use strict';

  function create(rng) {
    rng = rng || Math.random;
    let aimOffset = 0;
    let wait = 0;
    return function drive(game, dt) {
      const p = game.paddle;
      let target = null;
      let lowest = Infinity;
      for (const b of game.balls) {
        if (!b.stuck && b.dy < 0 && b.y < lowest) { lowest = b.y; target = b; }
      }
      let x = p.x;
      if (target) {
        // Predict where the ball reaches paddle height, folding off the side walls.
        const t = Math.max(0, (target.y - p.y) / -target.dy);
        const edge = 13 - 0.36;
        let px = target.x + target.dx * t + edge;
        px = ((px % (4 * edge)) + 4 * edge) % (4 * edge);
        if (px > 2 * edge) px = 4 * edge - px;
        x = px - edge + aimOffset * p.w;
      } else if (game.drops.length) {
        x = game.drops[0].x;
      } else if (game.balls[0]) {
        x = game.balls[0].x;
      }
      const max = 34 * dt;
      game.movePaddleBy(Math.max(-max, Math.min(max, x - p.x)));
      for (const e of game.events) {
        if (e.type === 'paddle' || e.type === 'catch') aimOffset = (rng() - 0.5) * 0.85;
      }
      wait -= dt;
      const needsAction = game.phase === 'serve' || game.balls.some((b) => b.stuck) || game.effects.laser;
      if (needsAction && wait <= 0) {
        game.action();
        wait = 0.4;
      }
    };
  }

  return { create };
});
