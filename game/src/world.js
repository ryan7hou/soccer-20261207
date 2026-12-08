// The match rules and state, with no drawing and no browser in it: the two teams, the ball,
// the clock, goals, kick-offs, half-time and full-time. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Everything random comes from the seeded generator, so the same seed
// always plays the same match.

import {
  BALL, FIELD, FORMATION, GOAL, GOAL_PAUSE_SECONDS, HALF_SECONDS,
  HALFTIME_SECONDS, PITCH, PLAYER, STEP, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_HALFTIME = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICK = 8;
export const EVENT_SAVE = 16;
export const EVENT_KICKOFF = 32;

/** Phases the match itself moves through; the screens in main.js mirror these. */
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

const GOAL_TOP = PITCH.y + (PITCH.h - GOAL.mouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + GOAL.mouth;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a player stands at kick-off: formation spot on the side its team defends. */
export function formationSpot(team, index, half) {
  const spot = FORMATION[index];
  const attacksRight = (team === 0) === (half === 1);
  const x = attacksRight
    ? PITCH.x + spot.x * PITCH.w
    : PITCH.x + (1 - spot.x) * PITCH.w;
  return { x, y: PITCH.y + spot.y * PITCH.h };
}

/** The goal a team attacks this half. 0 is the left goal, 1 the right goal. */
export function attackGoal(team, half) {
  return (team === 0) === (half === 1) ? 1 : 0;
}

export function goalCentre(goalIndex) {
  const x = goalIndex === 0 ? PITCH.x : PITCH.x + PITCH.w;
  return { x, y: PITCH.y + PITCH.h / 2 };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < FORMATION.length; index += 1) {
      players.push({
        team,
        index,
        role: FORMATION[index].role,
        number: index + 1,
        x: 0, y: 0, vx: 0, vy: 0,
        facing: team === 0 ? 0 : Math.PI,
        stamina: 100,
        tackleTimer: 0,
        kickTimer: 0,
        settleTimer: 0,
        homeX: 0, homeY: 0,
        controlled: false,
      });
    }
  }
  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: 0, moving: false };
  const state = {
    players, ball,
    score: [0, 0],
    half: 1,
    clock: 0, // seconds played in this half
    matchClock: 0, // seconds played in the whole match
    phase: PHASE_KICKOFF,
    phaseTimer: 0,
    kickoffTeam: 0,
    goalScorer: -1,
    goalFlash: 0,
    shots: [0, 0],
    crowdExcite: 0,
  };

  function placeForKickoff(kickoffTeam) {
    for (const player of players) {
      const spot = formationSpot(player.team, player.index, state.half);
      player.x = spot.x;
      player.y = spot.y;
      player.homeX = spot.x;
      player.homeY = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.tackleTimer = 0;
      player.kickTimer = 0;
      player.facing = attackGoal(player.team, state.half) === 1 ? 0 : Math.PI;
    }
    // The kick-off team's forward starts on the ball, the other forward waits outside the circle.
    const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    ball.x = PITCH.x + PITCH.w / 2;
    ball.y = PITCH.y + PITCH.h / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = kicker;
    ball.lastTouch = kickoffTeam;
    ball.moving = false;
    kicker.settleTimer = 0.8;
    kicker.x = ball.x - (attackGoal(kickoffTeam, state.half) === 1 ? 24 : -24);
    kicker.y = ball.y;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = 0.9;
    state.goalScorer = -1;
    state.goalFlash = 0;
  }

  function reset() {
    state.score = [0, 0];
    state.half = 1;
    state.clock = 0;
    state.matchClock = 0;
    state.kickoffTeam = 0;
    state.shots = [0, 0];
    state.crowdExcite = 0;
    for (const player of players) {
      player.stamina = 100;
      player.controlled = false;
    }
    placeForKickoff(0);
  }

  /** Kick the ball from `player` toward (tx, ty) at `speed`. */
  function kickBall(player, tx, ty, speed) {
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / len) * speed;
    ball.vy = (dy / len) * speed;
    ball.owner = null;
    ball.lastTouch = player.team;
    ball.moving = true;
    player.kickTimer = 0.35;
    player.facing = Math.atan2(dy, dx);
    return EVENT_KICK;
  }

  function shootAtGoal(player) {
    const goal = goalCentre(attackGoal(player.team, state.half));
    // A shot from distance is wilder: the aim spread grows with range, so a long
    // shot often misses the mouth altogether and rattles the wall instead.
    const range = distance(player.x, player.y, goal.x, goal.y);
    const spread = 22 + range * 0.2;
    const aimY = goal.y + (random() - 0.5) * 2 * spread;
    state.shots[player.team] += 1;
    return kickBall(player, goal.x, aimY, BALL.shootSpeed);
  }

  function passTo(player, mate) {
    return kickBall(player, mate.x + mate.vx * 0.25, mate.y + mate.vy * 0.25, BALL.passSpeed);
  }

  function givePossession(player) {
    ball.owner = player;
    ball.lastTouch = player.team;
    ball.vx = 0;
    ball.vy = 0;
    ball.moving = false;
    // A player who just won the ball settles it first: no instant pass back, so the
    // game builds up instead of pinging the ball between two players.
    player.settleTimer = 0.8;
  }

  /** A goalkeeper's clearance: long, high and wide, up the wing — never a short ball
   * through the middle where a forward is waiting to cut it out. */
  function clearBall(player) {
    const dir = attackGoal(player.team, state.half) === 1 ? 1 : -1;
    const wingY = ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 70 : PITCH.y + PITCH.h - 70;
    const tx = PITCH.x + PITCH.w / 2 + dir * PITCH.w * 0.28;
    return kickBall(player, tx, wingY, 700);
  }

  function movePlayer(player, mx, my, dt, sprint) {
    const len = Math.hypot(mx, my);
    const want = len > 0.01 ? 1 : 0;
    const speed = (sprint && player.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.runSpeed) * want;
    const tx = len > 0.01 ? (mx / len) * speed : 0;
    const ty = len > 0.01 ? (my / len) * speed : 0;
    player.vx += clamp(tx - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    player.vy += clamp(ty - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    player.x = clamp(player.x + player.vx * dt, PITCH.x - GOAL.depth, PITCH.x + PITCH.w + GOAL.depth);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + 4, PITCH.y + PITCH.h - 4);
    if (sprint && want) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
    if (len > 0.01) player.facing = Math.atan2(my, mx);
    if (player.tackleTimer > 0) player.tackleTimer -= dt;
    if (player.kickTimer > 0) player.kickTimer -= dt;
    if (player.settleTimer > 0) player.settleTimer -= dt;
  }

  function moveBall(dt) {
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + Math.cos(owner.facing) * (PLAYER.radius + BALL.radius - 2);
      ball.y = owner.y + Math.sin(owner.facing) * (PLAYER.radius + BALL.radius - 2);
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    ball.moving = Math.hypot(ball.vx, ball.vy) > 30;

    // Goal mouths: the ball crosses the line between the posts and it is a goal.
    if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) {
      if (ball.x < PITCH.x - GOAL.depth) return scoreGoal(1);
      if (ball.x > PITCH.x + PITCH.w + GOAL.depth) return scoreGoal(0);
    }
    // Walls everywhere else: bounce, with the goal frame's sides too.
    if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.8; }
    if (ball.y > PITCH.y + PITCH.h - BALL.radius) { ball.y = PITCH.y + PITCH.h - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.8; }
    if (ball.x < PITCH.x + BALL.radius && !(ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM)) {
      ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.8;
    }
    if (ball.x > PITCH.x + PITCH.w - BALL.radius && !(ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM)) {
      ball.x = PITCH.x + PITCH.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.8;
    }
    // The ball ran behind the goal line outside the mouth: it went out, bring it back in play.
    if (ball.x < PITCH.x - GOAL.depth) { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.6; }
    if (ball.x > PITCH.x + PITCH.w + GOAL.depth) { ball.x = PITCH.x + PITCH.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.6; }
    return 0;
  }

  function scoreGoal(attackingTeam) {
    state.score[attackingTeam] += 1;
    state.goalScorer = attackingTeam;
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_PAUSE_SECONDS;
    state.goalFlash = 1;
    state.crowdExcite = 1;
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    return EVENT_GOAL;
  }

  function trapLooseBall() {
    if (ball.owner) return 0;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    let best = null;
    let bestD = Infinity;
    for (const player of players) {
      if (player.kickTimer > 0) continue;
      // A goalkeeper dives: a fast ball at the goal is smothered from a little
      // further out than a foot can trap it — but a shot to the corner still beats it.
      const radius = player.role === 'GK' && ballSpeed > 420 ? 32 : BALL.trapRadius;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < radius && d < bestD) { bestD = d; best = player; }
    }
    if (!best) return 0;
    // A goalkeeper smothers a fast ball: a save, and the ball is theirs.
    if (best.role === 'GK' && ballSpeed > 420) {
      givePossession(best);
      return EVENT_SAVE;
    }
    givePossession(best);
    return 0;
  }

  function tackleCarrier() {
    const carrier = ball.owner;
    if (!carrier) return;
    for (const player of players) {
      if (player.team === carrier.team || player.tackleTimer > 0) continue;
      if (distance(player.x, player.y, carrier.x, carrier.y) < PLAYER.tackleRange) {
        // A challenge does not always win the ball: half the time the carrier rides
        // it and keeps going, and the challenger cannot try again for a while.
        player.tackleTimer = PLAYER.tackleCooldown;
        if (random() >= 0.5) return;
        // The ball pops loose toward the tackler's own half, and the tackled player
        // cannot trap it straight back: a tackle has to mean something.
        const dir = attackGoal(player.team, state.half) === 1 ? 1 : -1;
        ball.owner = null;
        ball.vx = dir * 160 + (random() - 0.5) * 120;
        ball.vy = (random() - 0.5) * 220;
        ball.lastTouch = player.team;
        ball.moving = true;
        carrier.tackleTimer = PLAYER.tackleCooldown;
        carrier.kickTimer = 0.6;
        return;
      }
    }
  }

  /**
   * One fixed step. `moves` is a map from player index to {mx, my, sprint} for the
   * human-controlled players; every other player is driven by the AI in ai.js through
   * the `drive` callback the caller passes in. Returns event bit flags.
   */
  function step(dt, drive) {
    let events = 0;
    if (state.phase === PHASE_FULLTIME) return events;

    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      state.goalFlash = Math.max(0, state.goalFlash - dt * 0.5);
      state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.35);
      if (state.phaseTimer <= 0) {
        state.kickoffTeam = 1 - state.goalScorer;
        placeForKickoff(state.kickoffTeam);
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === PHASE_HALFTIME) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.half = 2;
        state.clock = 0;
        state.kickoffTeam = 1;
        placeForKickoff(1);
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer > 0) return events;
      state.phase = PHASE_PLAY;
    }

    // The clock runs only while the ball is in play.
    state.clock += dt;
    state.matchClock += dt;
    if (state.half === 1 && state.clock >= HALF_SECONDS) {
      state.phase = PHASE_HALFTIME;
      state.phaseTimer = HALFTIME_SECONDS;
      ball.owner = null;
      return events | EVENT_HALFTIME;
    }
    if (state.half === 2 && state.clock >= HALF_SECONDS) {
      state.phase = PHASE_FULLTIME;
      ball.owner = null;
      return events | EVENT_FULLTIME;
    }

    if (drive) drive(dt);
    events |= moveBall(dt);
    if (state.phase === PHASE_GOAL) return events;
    events |= trapLooseBall();
    tackleCarrier();
    return events;
  }

  reset();
  return {
    state, reset, step, placeForKickoff, random,
    kickBall, shootAtGoal, passTo, givePossession, movePlayer, clearBall,
    attackGoal, goalCentre, formationSpot,
  };
}

/** The clock as a "MM:SS" string for the scoreboard. */
export function clockText(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export { FIELD, PITCH, GOAL, GOAL_TOP, GOAL_BOTTOM, TEAMS };
