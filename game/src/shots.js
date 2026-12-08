// The screenshot scenes behind ?shot=kickoff|cover|play|fulltime. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, with the autopilot driving
// the home team exactly as the AI drives the away team, so the frame is what a real match
// looks like and the same seed always gives the same frame.

import { PITCH, STEP } from './config.js';
import { PHASE_FULLTIME, PHASE_PLAY } from './world.js';
import { driveTeam } from './ai.js';
import { SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

/** The driver the staged match uses: the AI runs both teams, kicks included. */
function makeDriver(world) {
  return function drive() {
    driveTeam(world, SAMPLE, null, (player, action, mate) => {
      if (player.kickTimer > 0) return;
      if (action === 'shoot') world.shootAtGoal(player);
      else if (action === 'pass' && mate) world.passTo(player, mate);
      else if (action === 'clear') world.clearBall(player);
    }, true);
  };
}

/** Step the world forward `seconds`, stopping early when `until` says so. */
function simulate(world, seconds, until) {
  const drive = makeDriver(world);
  const steps = Math.round(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    world.step(SAMPLE, drive);
    if (until && until(world)) break;
    if (world.state.phase === PHASE_FULLTIME) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best-result
 * line to show. Any name other than cover/play/fulltime is the kick-off title scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'cover') {
    // An attacking moment well into the match: stop when Azure carry the ball deep
    // into the attacking third after the opening exchanges, so the cover shows a
    // real attack bearing down on the Ember goal.
    simulate(world, 80, (w) => {
      const ball = w.state.ball;
      return w.state.matchClock > 20 && ball.owner && ball.owner.team === 0
        && ball.x > PITCH.x + PITCH.w * 0.72;
    });
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'play') {
    simulate(world, 75, null);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'fulltime') {
    simulate(world, 200, null);
    return { screen: SCREEN_FULLTIME, best: '' };
  }
  return { screen: SCREEN_TITLE, best: '' };
}

export { PHASE_PLAY };
