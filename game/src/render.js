// Everything the eye sees: the stands and crowd, the marked pitch, the goals, the teams,
// the ball, the scoreboard and every screen. Drawing only reads the world state, so the
// same state always paints the same frame.

import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { attackGoal, clockText, GOAL_BOTTOM, GOAL_TOP, goalCentre } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

/** Crowd dots, seeded once per page load: their seats never move, only their excitement does. */
function makeCrowd(random) {
  const dots = [];
  const colours = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, '#f5f5f0'];
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 46; col += 1) {
      dots.push({
        x: 40 + col * 26 + (row % 2) * 13,
        y: 26 + row * 13,
        top: random() < 0.5,
        colour: colours[Math.floor(random() * colours.length)],
        phase: random() * Math.PI * 2,
      });
    }
  }
  return dots;
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const crowd = makeCrowd(random);
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offsetX = (canvas.width - FIELD.width * scale) / 2;
    offsetY = (canvas.height - FIELD.height * scale) / 2;
  }

  function drawCrowd(state, time) {
    const excite = state.crowdExcite;
    for (const dot of crowd) {
      const bounce = excite > 0 ? Math.abs(Math.sin(time * 9 + dot.phase)) * 7 * excite : 0;
      const y = dot.top ? dot.y - bounce : FIELD.height - dot.y + bounce;
      ctx.fillStyle = dot.colour;
      ctx.globalAlpha = 0.55 + excite * 0.45;
      ctx.beginPath();
      ctx.arc(dot.x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Grass with mowing stripes.
    for (let stripe = 0; stripe < 11; stripe += 1) {
      ctx.fillStyle = stripe % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (stripe * PITCH.w) / 11, PITCH.y, PITCH.w / 11 + 1, PITCH.h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and corner arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 168), PITCH.y + 108, 168, PITCH.h - 216);
      ctx.strokeRect(Math.min(x0, x0 + dir * 64), PITCH.y + 186, 64, PITCH.h - 372);
      ctx.beginPath();
      ctx.arc(x0 + dir * 118, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      for (const cornerY of [PITCH.y, PITCH.y + PITCH.h]) {
        ctx.beginPath();
        ctx.arc(x0, cornerY, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
        ctx.stroke();
      }
    }
  }

  function drawGoal(goalIndex) {
    const x = goalIndex === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.w;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, GOAL_TOP, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= GOAL.depth; gx += 9) {
      ctx.beginPath();
      ctx.moveTo(x + gx, GOAL_TOP);
      ctx.lineTo(x + gx, GOAL_BOTTOM);
      ctx.stroke();
    }
    for (let gy = GOAL_TOP; gy <= GOAL_BOTTOM; gy += 12) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + GOAL.depth, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + (goalIndex === 0 ? GOAL.depth : 0), GOAL_TOP);
    ctx.lineTo(x + (goalIndex === 0 ? GOAL.depth : 0), GOAL_BOTTOM);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, GOAL_TOP);
    ctx.lineTo(x + GOAL.depth, GOAL_TOP);
    ctx.moveTo(x, GOAL_BOTTOM);
    ctx.lineTo(x + GOAL.depth, GOAL_BOTTOM);
    ctx.stroke();
  }

  function drawPlayer(player, state) {
    const team = TEAMS[player.team];
    const kit = player.role === 'GK' ? team.keeper : team.kit;
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + 5, PLAYER.radius, PLAYER.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kit;
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Facing tick and shirt number.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + Math.cos(player.facing) * (PLAYER.radius + 6), player.y + Math.sin(player.facing) * (PLAYER.radius + 6));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    if (player.controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar under the controlled player.
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(player.x - 18, player.y + PLAYER.radius + 8, 36, 5);
      ctx.fillStyle = player.stamina > 30 ? '#7ee787' : '#f2c94c';
      ctx.fillRect(player.x - 18, player.y + PLAYER.radius + 8, 36 * (player.stamina / 100), 5);
    }
  }

  function drawBall(ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 240) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x + 3, ball.y + 4, BALL.radius, BALL.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // A pale halo so the ball reads at a glance even in a crowd of players.
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius + 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ball;
    ctx.strokeStyle = '#5a6068';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballMark;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - 5.5, ball.y - 4, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x + 5.5, ball.y - 4, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x, ball.y + 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const w = 460;
    const h = 56;
    const x = (FIELD.width - w) / 2;
    const y = 14;
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    roundRect(x, y, w, h, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(TEAMS[0].short, x + 62, y + h / 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${state.score[0]}  -  ${state.score[1]}`, x + w / 2, y + h / 2 + 1);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].short, x + w - 62, y + h / 2 + 1);
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    const halfLabel = state.phase === 'fulltime' ? 'FULL-TIME' : state.half === 1 ? '1ST HALF' : '2ND HALF';
    ctx.fillText(`${clockText(state.clock)}  ·  ${halfLabel}`, x + w / 2, y + h - 2);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function banner(text, sub, colour) {
    ctx.fillStyle = 'rgba(8,14,10,0.72)';
    ctx.fillRect(0, FIELD.height / 2 - 74, FIELD.width, 148);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour || '#ffffff';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(text, FIELD.width / 2, FIELD.height / 2 - 16);
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `22px ${FONT}`;
      ctx.fillText(sub, FIELD.width / 2, FIELD.height / 2 + 42);
    }
  }

  function drawControlsHint() {
    ctx.textAlign = 'center';
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('WASD / Arrows move  ·  SPACE shoot  ·  X pass  ·  SHIFT sprint  ·  Click shoot toward cursor  ·  P pause', FIELD.width / 2, FIELD.height - 16);
  }

  function drawTitle(state, best) {
    drawCrowd(state, 0);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    for (const player of state.players) drawPlayer(player, state);
    drawBall(state.ball);
    drawScoreboard(state);
    ctx.fillStyle = 'rgba(8,16,11,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('SUNSET CUP', FIELD.width / 2, 218);
    ctx.fillStyle = '#ffffff';
    ctx.font = `28px ${FONT}`;
    ctx.fillText('Azure FC  vs  Ember Rovers', FIELD.width / 2, 272);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `19px ${FONT}`;
    ctx.fillText('Two halves of 90 seconds. Outscore the Ember Rovers before the final whistle.', FIELD.width / 2, 316);
    ctx.fillText('You are Azure — the ringed player. The nearest Azure outfield player answers your keys.', FIELD.width / 2, 346);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press SPACE or click to kick off', FIELD.width / 2, 412);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('WASD / Arrows move · SPACE shoot · X pass · SHIFT sprint · P pause · M mute', FIELD.width / 2, 452);
    if (best && best.length > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(best, FIELD.width / 2, 496);
    }
  }

  function drawFulltime(state) {
    drawCrowd(state, state.matchClock);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    for (const player of state.players) drawPlayer(player, state);
    drawBall(state.ball);
    drawScoreboard(state);
    ctx.fillStyle = 'rgba(8,16,11,0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const home = state.score[0];
    const away = state.score[1];
    const result = home > away ? 'AZURE WIN!' : home < away ? 'EMBER WIN' : 'A DRAW';
    const colour = home > away ? PALETTE.gold : home < away ? '#e07a5f' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText(result, FIELD.width / 2, 240);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(`Azure ${home}  -  ${away} Ember`, FIELD.width / 2, 312);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(`Shots: Azure ${state.shots[0]} · Ember ${state.shots[1]}`, FIELD.width / 2, 362);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press SPACE or click to play again', FIELD.width / 2, 430);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('The Sunset Cup is decided on the night — no extra time, no penalties.', FIELD.width / 2, 468);
  }

  function draw(state, screen, best) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    const time = state.matchClock;

    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    if (screen === SCREEN_FULLTIME) {
      drawFulltime(state);
      return;
    }
    drawCrowd(state, time);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    for (const player of state.players) drawPlayer(player, state);
    drawBall(state.ball);
    drawScoreboard(state);
    drawControlsHint();
    if (state.phase === 'goal') {
      const scorer = state.goalScorer === 0 ? TEAMS[0].name : TEAMS[1].name;
      banner('GOAL!', `${scorer} score — ${state.score[0]} : ${state.score[1]}`, PALETTE.gold);
    } else if (state.phase === 'halftime') {
      banner('HALF-TIME', `Azure ${state.score[0]}  -  ${state.score[1]} Ember · ends swap`, '#ffffff');
    } else if (screen === SCREEN_PAUSED) {
      banner('PAUSED', 'Press P or click to carry on', '#ffffff');
    }
  }

  return { draw, resize };
}
