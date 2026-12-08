// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full-time, with goal
// and half-time banners over play.
//
// ?seed=N fixes the match. ?shot=kickoff|cover|play|fulltime (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?startAt=N starts a match that many seconds in, for testing the late game.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_HALFTIME, EVENT_KICK,
  EVENT_KICKOFF, EVENT_SAVE, PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME,
} from './world.js';
import { bestPassTarget, driveTeam, pickControlled } from './ai.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const startAtParam = Number.parseFloat(params.get('startAt') ?? '');
const startAt = Number.isFinite(startAtParam) ? Math.max(0, Math.min(175, startAtParam)) : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

function bestLine() {
  try {
    const saved = window.localStorage.getItem(BEST_KEY);
    return saved || '';
  } catch {
    return '';
  }
}

function saveBest() {
  try {
    const home = world.state.score[0];
    const away = world.state.score[1];
    const line = home > away
      ? `Best: Azure ${home} - ${away} Ember — a Sunset Cup win`
      : `Last: Azure ${home} - ${away} Ember`;
    window.localStorage.setItem(BEST_KEY, line);
  } catch {
    // Storage can be off (private windows): the best line then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotScore = world.state.score.slice();
      window.__shotClock = world.state.matchClock;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  // A read-only handle for automated playtests: the live match state.
  window.__match = world.state;
  let screen = SCREEN_TITLE;
  let controlled = null;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    if (startAt > 0) {
      // Testing aid: jump the clock forward so the late game can be reached quickly.
      // Past 90 seconds means the second half, with the clock counting from there.
      if (startAt >= 90) {
        world.state.half = 2;
        world.state.clock = startAt - 90;
        world.state.matchClock = startAt;
        world.placeForKickoff(1);
      } else {
        world.state.clock = startAt;
        world.state.matchClock = startAt;
      }
    }
    controlled = pickControlled(world);
    if (controlled) controlled.controlled = true;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Azure kick off. First to the most goals wins.');
  }

  function endGame() {
    screen = SCREEN_FULLTIME;
    saveBest();
    const home = world.state.score[0];
    const away = world.state.score[1];
    announce(home > away ? `Full-time. Azure win ${home} to ${away}.` : home < away ? `Full-time. Ember win ${away} to ${home}.` : `Full-time. A ${home} all draw.`);
  }

  function switchControlled() {
    if (controlled) controlled.controlled = false;
    controlled = pickControlled(world);
    if (controlled) controlled.controlled = true;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME)) {
      audio.unlock();
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY && screen !== SCREEN_PAUSED) return;
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    const mouse = input.takeMouse();
    if (actions & ACTION_SWITCH) switchControlled();
    if (!controlled || world.state.ball.owner !== controlled) return;
    if (actions & ACTION_SHOOT) {
      audio.kick();
      world.shootAtGoal(controlled);
    } else if (actions & ACTION_PASS) {
      const mate = bestPassTarget(world, controlled);
      if (mate) {
        audio.kick();
        world.passTo(controlled, mate);
      }
    } else if (mouse.clicked) {
      // Click shoots toward the cursor; clicking a teammate passes to them.
      const mate = world.state.players.find((p) => p.team === 0 && p.role !== 'GK'
        && Math.hypot(p.x - mouse.clickX, p.y - mouse.clickY) < 30);
      audio.kick();
      if (mate && mate !== controlled) world.passTo(controlled, mate);
      else world.kickBall(controlled, mouse.clickX, mouse.clickY, 780);
    }
  }

  function drive(dt) {
    driveTeam(world, dt, controlled, (player, action, mate) => {
      if (player.kickTimer > 0) return;
      if (action === 'shoot') world.shootAtGoal(player);
      else if (action === 'pass' && mate) world.passTo(player, mate);
      else if (action === 'clear') world.clearBall(player);
    }, false);
    // The human's player answers the keys; switch when the ball changes hands.
    if (controlled) {
      const dir = input.direction();
      world.movePlayer(controlled, dir.mx, dir.my, dt, dir.sprint);
      const ball = world.state.ball;
      if (ball.owner && ball.owner.team !== 0) switchControlled();
      else if (!ball.owner) {
        const nearest = pickControlled(world);
        if (nearest !== controlled && Math.hypot(nearest.x - ball.x, nearest.y - ball.y) < 120) switchControlled();
      }
    }
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.whistle(1);
      const scorer = world.state.goalScorer === 0 ? 'Azure' : 'Ember';
      announce(`Goal! ${scorer} score. ${world.state.score[0]} to ${world.state.score[1]}.`);
    }
    if (events & EVENT_HALFTIME) {
      audio.whistle(2);
      announce(`Half-time. Azure ${world.state.score[0]}, Ember ${world.state.score[1]}.`);
    }
    if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      endGame();
    }
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_KICKOFF) announce(world.state.half === 2 ? 'Second half. Ember kick off.' : 'Kick-off.');
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen's backdrop: the teams wait at kick-off, nothing plays.
      return;
    }
    const events = world.step(STEP, drive);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, bestLine());
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
