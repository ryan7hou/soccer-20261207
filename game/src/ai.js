// The brains for everyone the human is not driving: the opponent team, the teammates,
// the goalkeepers, and the autopilot that plays the human's team in the screenshot scenes.
// All of it reads the match state and the seeded generator only, so a staged match is
// deterministic from its seed.

import { BALL, PITCH, PLAYER } from './config.js';
import { attackGoal, goalCentre } from './world.js';

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function toward(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay) || 1;
  return { mx: (bx - ax) / d, my: (by - ay) / d };
}

/** The nearest player of `team` to a point, optionally skipping one player. */
export function nearestPlayer(players, team, x, y, skip) {
  let best = null;
  let bestD = Infinity;
  for (const player of players) {
    if (player.team !== team || player === skip) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestD) { bestD = d; best = player; }
  }
  return best;
}

/** The teammate best placed to receive a pass: ahead of the carrier, in space. */
export function bestPassTarget(world, carrier) {
  const goal = goalCentre(attackGoal(carrier.team, world.state.half));
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.state.players) {
    if (mate.team !== carrier.team || mate === carrier || mate.role === 'GK') continue;
    const forward = (mate.x - carrier.x) * (goal.x - carrier.x) + (mate.y - carrier.y) * (goal.y - carrier.y);
    const nearestFoe = nearestPlayer(world.state.players, 1 - carrier.team, mate.x, mate.y, null);
    const foeD = nearestFoe ? distance(nearestFoe.x, nearestFoe.y, mate.x, mate.y) : 999;
    const score = forward / 1000 + foeD / 40 + (mate.role === 'FW' ? 1.5 : 0);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

/**
 * Decide what the carrier does: shoot when close to goal, pass when a marked man closes
 * in, else dribble toward goal. Returns 'shoot' | 'pass' | null.
 */
export function carrierDecision(world, carrier, random) {
  // Still settling the ball: dribble, never pass or shoot on the first touch.
  if (carrier.settleTimer > 0) return null;
  const goal = goalCentre(attackGoal(carrier.team, world.state.half));
  const goalD = distance(carrier.x, carrier.y, goal.x, goal.y);
  const foe = nearestPlayer(world.state.players, 1 - carrier.team, carrier.x, carrier.y, null);
  const foeD = foe ? distance(foe.x, foe.y, carrier.x, carrier.y) : 999;
  // Close in, shoot. From mid-range, shoot through a clear lane when it opens.
  if (goalD < 260 && carrier.kickTimer <= 0) return 'shoot';
  if (foeD < 45 && random() < 0.7) return 'pass';
  if (goalD < 380 && foeD > 130 && random() < 0.2) return 'shoot';
  return null;
}

/**
 * Drive every player the human is not controlling. `controlled` is the human's player (or
 * null in the screenshot scenes, where the autopilot drives the home team instead).
 * `onAction` receives (player, 'shoot'|'pass') when an AI player decides to kick.
 */
export function driveTeam(world, dt, controlled, onAction, autopilot) {
  const { state } = world;
  const ball = state.ball;
  for (const player of state.players) {
    if (player === controlled) continue;
    const isHome = player.team === 0;
    const goal = goalCentre(attackGoal(player.team, state.half));
    const ownGoal = goalCentre(1 - attackGoal(player.team, state.half));
    let mx = 0;
    let my = 0;
    let sprint = false;

    if (player.role === 'GK') {
      // The keeper holds the line and shuffles with the ball. It only leaves the line
      // for a slow loose ball the other team touched, very close in, when it is the
      // nearest player to it — never its own team's pass, never a fast ball, or it gets
      // dragged out of the goal and beaten on the counter.
      const guardX = ownGoal.x + (attackGoal(player.team, state.half) === 1 ? -26 : 26);
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const closest = nearestPlayer(state.players, player.team, ball.x, ball.y, null);
      const rush = !ball.owner && ball.lastTouch !== player.team && ballSpeed < 300
        && distance(ball.x, ball.y, ownGoal.x, ownGoal.y) < 95 && closest === player;
      const tx = rush ? ball.x : guardX;
      // The keeper covers the angle, not the ball's line: it stands part-way toward
      // the ball's height, so a shot to the far corner can still beat it.
      const coverY = ownGoal.y + (ball.y - ownGoal.y) * 0.3;
      const ty = rush ? ball.y : clamp(coverY, ownGoal.y - 95, ownGoal.y + 95);
      const move = toward(player.x, player.y, tx, ty);
      mx = move.mx;
      my = move.my;
      // Out of position with a fast ball about: sprint back to the line.
      if (!ball.owner && ballSpeed > 420) sprint = true;
      // With the ball, the keeper clears it long and wide, never a short pass
      // through the middle where a forward waits to cut it out.
      if (ball.owner === player && player.kickTimer <= 0) onAction(player, 'clear');
    } else if (ball.owner === player) {
      // With the ball: dribble at the goal, shoot or pass when the moment comes.
      const decision = carrierDecision(world, player, world.random);
      if (decision === 'shoot' && player.kickTimer <= 0) onAction(player, 'shoot');
      else if (decision === 'pass' && player.kickTimer <= 0) {
        const mate = bestPassTarget(world, player);
        if (mate) onAction(player, 'pass', mate);
      }
      const move = toward(player.x, player.y, goal.x, goal.y);
      mx = move.mx;
      my = move.my;
      sprint = distance(player.x, player.y, goal.x, goal.y) > 300;
    } else if (ball.owner && ball.owner.team === player.team) {
      // A teammate has it: hold a wide support spot, mostly your own shape, so the
      // team stays spread across the pitch instead of bunching on the ball.
      const supportX = clamp(player.homeX + (ball.x - player.homeX) * 0.18, PITCH.x + 40, PITCH.x + PITCH.w - 40);
      const supportY = clamp(player.homeY + (ball.y - player.homeY) * 0.15, PITCH.y + 30, PITCH.y + PITCH.h - 30);
      const move = toward(player.x, player.y, supportX, supportY);
      if (distance(player.x, player.y, supportX, supportY) > 26) { mx = move.mx; my = move.my; }
    } else if (ball.owner && ball.owner.team !== player.team) {
      // The other team has it: the nearest two press, the rest drop to their shape.
      const pressers = state.players
        .filter((p) => p.team === player.team && p.role !== 'GK')
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y))
        .slice(0, 2);
      if (pressers.includes(player)) {
        const move = toward(player.x, player.y, ball.x, ball.y);
        mx = move.mx;
        my = move.my;
        sprint = true;
      } else {
        const dropX = clamp(player.homeX + (ball.x - player.homeX) * 0.15, PITCH.x + 30, PITCH.x + PITCH.w - 30);
        const dropY = clamp(player.homeY + (ball.y - player.homeY) * 0.15, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        const move = toward(player.x, player.y, dropX, dropY);
        if (distance(player.x, player.y, dropX, dropY) > 30) { mx = move.mx; my = move.my; }
      }
    } else {
      // Loose ball: the nearest outfield player of each team chases it, the rest hold shape.
      const chaser = nearestPlayer(state.players, player.team, ball.x, ball.y, null);
      const keeperChasing = player.role !== 'GK' && chaser === player;
      if (keeperChasing || (player.role === 'GK' && chaser === null)) {
        const move = toward(player.x, player.y, ball.x, ball.y);
        mx = move.mx;
        my = move.my;
        sprint = true;
      } else if (player.role !== 'GK') {
        const holdX = clamp(player.homeX + (ball.x - player.homeX) * 0.12, PITCH.x + 30, PITCH.x + PITCH.w - 30);
        const holdY = clamp(player.homeY + (ball.y - player.homeY) * 0.12, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        const move = toward(player.x, player.y, holdX, holdY);
        if (distance(player.x, player.y, holdX, holdY) > 30) { mx = move.mx; my = move.my; }
      }
    }

    // The autopilot plays the home team in the screenshot scenes exactly like an AI side.
    if (autopilot && isHome && player.role !== 'GK') {
      // (already driven above by the same team logic; nothing extra to do)
    }
    world.movePlayer(player, mx, my, dt, sprint);
  }
}

/** Pick the human's controlled player: the outfield player nearest the ball. */
export function pickControlled(world) {
  const { ball } = world.state;
  let best = null;
  let bestD = Infinity;
  for (const player of world.state.players) {
    if (player.team !== 0 || player.role === 'GK') continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = player; }
  }
  return best;
}

export { BALL, PLAYER };
