# Sunset Cup — make.fun bounty entry

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ryan7hou/soccer-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ryan7hou/soccer-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete 2D top-down soccer game for the
[“Make the best soccer game”](https://make.fun/bounty/best-soccer-game-20261207-1600) bounty.

**Sunset Cup** — Azure FC vs Ember Rovers, 5-a-side on a full marked pitch, two
halves of 90 seconds, played in a desktop browser from static files with no network
requests. All art is drawn in code; all sound is synthesised with WebAudio.

## How to play

- **WASD / Arrow keys** — move the ringed Azure player (the nearest outfield player
  to the ball answers your keys; control switches automatically when possession changes)
- **SPACE** — shoot at the Ember goal (or click anywhere to shoot toward the cursor)
- **X** — pass to the best-placed teammate (or click a teammate to pass to them)
- **SHIFT** — sprint (drains stamina, shown under the controlled player)
- **C** — switch player · **P** — pause · **M** — mute

## What is in the game

- Ball physics with friction, wall bounces and goal-mouth detection; kick-offs after
  every goal, ends swap at half-time, and a final whistle at full-time
- Opponent AI that presses, dribbles and shoots; teammates that spread into support
  positions; goalkeepers that hold the line, shuffle with the ball and smother shots
- Tackling that pops the ball loose, stamina that rewards shaping a move over chasing
- A crowd in the stands that jumps when a goal goes in, a GOAL! banner, and a
  scoreboard with the score, the clock and the half
- Title screen, pause, and a full-time screen with the result and shots on goal

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged scenes of the real game (`?shot=cover|kickoff|play|fulltime`
with a fixed seed): the cover is Azure attacking the Ember goal, then kick-off,
mid-match, and the full-time whistle.
