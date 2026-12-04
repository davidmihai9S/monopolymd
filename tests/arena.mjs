// Bot-vs-bot arena: pits two bot modules against each other.
//   node tests/arena.mjs <botA.mjs> <botB.mjs> [games=400] [players=2]
// Seats alternate A/B and every seed is played twice with the seats swapped,
// so luck cancels out. Prints each side's win rate.

import { createGame, apply, actor } from '../js/engine.js';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const [fa, fb, G = 400, N = 2] = process.argv.slice(2);
const load = async (f) => (await import(pathToFileURL(path.resolve(f)).href)).botMove;
const A = await load(fa);
const B = await load(fb);
const GAMES = Number(G);
const PLAYERS = Number(N);

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wins = { A: 0, B: 0, draw: 0 };
let rounds = 0;
for (let g = 0; g < GAMES; g++) {
  const rng = mulberry32(1000 + Math.floor(g / 2) * 7919);
  const flip = g % 2;
  const side = Array.from({ length: PLAYERS }, (_, i) => ((i + flip) % 2 ? 'B' : 'A'));
  const seats = side.map((x, i) => ({ name: x + i, bot: true }));
  let s = createGame(seats, { rounds: 150 }, rng);
  // createGame rotates seats; recover sides from the names.
  const sideOf = s.players.map((p) => p.name[0]);
  for (let k = 0; k < 30000 && s.phase !== 'over'; k++) {
    const who = actor(s);
    let m = null;
    // Ask each engine about the seats it owns.
    for (const [eng, tag] of [[A, 'A'], [B, 'B']]) {
      m = eng(s, (seat) => sideOf[seat] === tag);
      if (m) break;
    }
    if (!m) throw new Error(`stuck: phase ${s.phase} actor ${who}`);
    s = apply(s, m.seat, { ...m.action, seq: s.seq }, rng);
  }
  rounds += s.round;
  if (s.phase !== 'over' || s.winner < 0) wins.draw++;
  else wins[sideOf[s.winner]]++;
}
const pct = (x) => ((100 * x) / GAMES).toFixed(1) + '%';
console.log(`${PLAYERS}p x${GAMES}: A ${pct(wins.A)}  B ${pct(wins.B)}  draw ${pct(wins.draw)}  avg rounds ${(rounds / GAMES).toFixed(1)}`);
