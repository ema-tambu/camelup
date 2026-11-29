// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const R = require('../web/rules.js');

const [BLUE, GREEN, RED, YELLOW, PURPLE, WHITE, BLACK] = [0, 1, 2, 3, 4, 5, 6];

/** Build a game with explicit stacks: {space: [bottom, ..., top]} */
function game(stacks, nPlayers = 3) {
  const setup = [];
  for (const [space, camels] of Object.entries(stacks)) {
    for (const camel of camels) setup.push({ camel, space: Number(space) });
  }
  return R.newGame({ players: Array.from({ length: nPlayers }, () => ({})), seed: 7, setup });
}
const stack = (s, space) => R.stackAt(s, space);
const roll = (s, die, value, shown) => R.applyAction(s, { type: 'pyramid', outcome: { die, value, shown: shown ?? die } });

test('a moving camel carries the camels on top and lands on top of the destination', () => {
  const s = game({ 3: [GREEN, PURPLE, YELLOW], 5: [BLUE], 14: [WHITE], 16: [BLACK], 1: [RED] });
  roll(s, PURPLE, 2);
  assert.deepEqual(stack(s, 3), [GREEN]);
  assert.deepEqual(stack(s, 5), [BLUE, PURPLE, YELLOW]);
});

test('cheering tile: +1 space, on top, owner gets a coin', () => {
  const s = game({ 2: [RED], 6: [BLUE], 14: [WHITE], 16: [BLACK], 1: [GREEN, YELLOW, PURPLE] });
  R.applyAction(s, { type: 'tile', space: 5, side: 1 }); // player 0
  roll(s, RED, 3); // player 1 rolls: red 2 -> 5 (tile) -> 6
  assert.deepEqual(stack(s, 6), [BLUE, RED]);
  assert.equal(s.players[0].money, 4);
});

test('booing tile: -1 space, underneath the unit there', () => {
  const s = game({ 2: [RED], 4: [BLUE, GREEN], 14: [WHITE], 16: [BLACK], 1: [YELLOW, PURPLE] });
  R.applyAction(s, { type: 'tile', space: 5, side: -1 });
  roll(s, RED, 3);
  assert.deepEqual(stack(s, 4), [RED, BLUE, GREEN]);
});

test('booing tile can send a unit back under the camels it left', () => {
  const s = game({ 4: [BLUE, GREEN], 14: [WHITE], 16: [BLACK], 1: [RED, YELLOW, PURPLE] });
  R.applyAction(s, { type: 'tile', space: 5, side: -1 });
  roll(s, GREEN, 1);
  assert.deepEqual(stack(s, 4), [GREEN, BLUE]);
});

test('crazy camels move backwards and are influenced by tiles in reverse', () => {
  const s = game({ 1: [BLUE, GREEN, RED, YELLOW, PURPLE], 16: [WHITE], 14: [BLACK] });
  R.applyAction(s, { type: 'tile', space: 13, side: 1 });
  roll(s, R.GREY_DIE, 3, WHITE); // white 16 -> 13 (cheer: one more backwards) -> 12
  assert.equal(s.pos[WHITE], 12);
  assert.equal(s.players[0].money, 4);
});

test('grey die exception 1: the only crazy camel carrying racers moves', () => {
  const s = game({ 1: [GREEN, RED, YELLOW, PURPLE], 8: [WHITE, BLUE], 12: [BLACK] });
  roll(s, R.GREY_DIE, 1, BLACK);
  assert.equal(s.pos[WHITE], 7);
  assert.equal(s.pos[BLUE], 7);
  assert.equal(s.pos[BLACK], 12);
});

test('grey die exception 2: crazy camel directly on the other one moves', () => {
  const s = game({ 1: [BLUE, GREEN, RED, YELLOW, PURPLE], 12: [BLACK, WHITE] });
  roll(s, R.GREY_DIE, 2, BLACK);
  assert.equal(s.pos[WHITE], 10);
  assert.equal(s.pos[BLACK], 12);
});

test('grey die without exceptions moves the colour shown', () => {
  const s = game({ 1: [BLUE, GREEN, RED, YELLOW, PURPLE], 12: [BLACK], 14: [WHITE] });
  roll(s, R.GREY_DIE, 2, BLACK);
  assert.equal(s.pos[BLACK], 10);
  assert.equal(s.pos[WHITE], 14);
});

test('racers carried backwards across the finish line by a crazy camel are last', () => {
  const s = game({ 2: [BLACK, BLUE], 5: [GREEN, RED, YELLOW, PURPLE], 14: [WHITE] });
  const ev = roll(s, R.GREY_DIE, 3, BLACK);
  assert.ok(s.gameOver);
  assert.ok(ev.some((e) => e.type === 'cross'));
  assert.equal(s.result.loserCamel, BLUE);
  assert.equal(s.result.winnerCamel, PURPLE);
});

test('crossing the finish line ends the game, top of the crossing stack wins', () => {
  const s = game({ 15: [GREEN, RED], 16: [BLUE], 1: [YELLOW, PURPLE], 10: [WHITE], 11: [BLACK] });
  roll(s, GREEN, 2);
  assert.ok(s.gameOver);
  assert.equal(s.result.winnerCamel, RED);
  assert.deepEqual(R.ranking(s.pos, s.h).slice(0, 3), [RED, GREEN, BLUE]);
});

test('spectator tile placement rules', () => {
  const s = game({ 1: [BLUE, GREEN], 3: [RED, YELLOW, PURPLE], 14: [WHITE], 16: [BLACK] });
  let sp = R.legalTileSpaces(s, 0);
  assert.ok(!sp.includes(1) && !sp.includes(3) && !sp.includes(14) && !sp.includes(16));
  assert.ok(sp.includes(2) && sp.includes(15));
  R.applyAction(s, { type: 'tile', space: 8, side: 1 });
  sp = R.legalTileSpaces(s, 1);
  assert.ok(!sp.includes(7) && !sp.includes(8) && !sp.includes(9));
  // the owner may move its own tile next to where it was
  sp = R.legalTileSpaces(s, 0);
  assert.ok(sp.includes(7) && sp.includes(9) && !sp.includes(8));
});

test('leg scoring matches the rulebook example (9 EP)', () => {
  const s = game({ 9: [BLUE], 10: [PURPLE], 12: [YELLOW, GREEN], 1: [RED], 13: [WHITE], 14: [BLACK] });
  // green leads (on top of yellow), yellow second
  const p = s.players[0];
  p.money = 0;
  p.legTickets = [{ color: GREEN, value: 5 }, { color: GREEN, value: 2 }, { color: YELLOW, value: 5 }, { color: BLUE, value: 5 }];
  p.pyramidTickets = 1;
  s.pyramidTicketsLeft = 1;
  s.revealed = [0, 1, 2, 3].map((d) => ({ die: d, value: 1, shown: d, moved: d }));
  s.current = 0;
  // last die: grey moves white backwards, which ends the leg (+1 pyramid ticket)
  const ev = roll(s, R.GREY_DIE, 1, WHITE);
  const leg = ev.find((e) => e.type === 'legEnd');
  assert.equal(leg.first, GREEN);
  assert.equal(leg.second, YELLOW);
  assert.equal(leg.scores[0].delta, 9);
  assert.equal(s.leg, 2);
  assert.equal(s.current, 1);
  assert.equal(s.pyramidTicketsLeft, 5);
  assert.deepEqual(s.ticketStacks[GREEN], [5, 3, 2, 2]);
});

test('final scoring pays 8/5/3/2/1 to correct cards in order and -1 to wrong ones', () => {
  const s = game({ 16: [GREEN], 1: [PURPLE, BLUE, RED, YELLOW], 10: [WHITE], 11: [BLACK] }, 5);
  s.players.forEach((p) => { p.money = 10; });
  s.winnerPile = [
    { player: 0, color: BLUE }, { player: 1, color: YELLOW },
    { player: 2, color: GREEN }, { player: 3, color: GREEN },
  ];
  s.loserPile = [
    { player: 4, color: PURPLE }, { player: 0, color: BLUE }, { player: 1, color: RED },
    { player: 2, color: PURPLE }, { player: 3, color: PURPLE },
  ];
  s.current = 4;
  roll(s, GREEN, 1);
  assert.ok(s.gameOver);
  // after leg scoring (player 4 has 1 pyramid ticket) then final scoring
  assert.deepEqual(s.players.map((p) => p.money), [10 - 1 - 1, 10 - 1 - 1, 10 + 8 + 5, 10 + 5 + 3, 10 + 1 + 8]);
});

test('money never drops below zero', () => {
  const s = game({ 9: [BLUE], 10: [PURPLE], 12: [YELLOW, GREEN], 1: [RED], 13: [WHITE], 14: [BLACK] });
  s.players[0].money = 1;
  s.players[0].legTickets = [{ color: RED, value: 5 }, { color: BLUE, value: 5 }, { color: PURPLE, value: 5 }];
  s.pyramidTicketsLeft = 1;
  s.revealed = [0, 1, 2, 3].map((d) => ({ die: d, value: 1, shown: d, moved: d }));
  s.current = 1;
  roll(s, R.GREY_DIE, 1, WHITE);
  assert.equal(s.players[0].money, 0);
});

test('random games always terminate and keep stacks consistent', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const s = R.newGame({ players: [{}, {}, {}, {}], seed });
    let guard = 0;
    while (!s.gameOver && guard++ < 1000) {
      const acts = R.legalActions(s);
      const a = acts[R.randInt(s, acts.length)];
      R.applyAction(s, a);
      // heights on every space are 0..n-1
      for (let sp = -3; sp <= 20; sp++) {
        const hs = [0, 1, 2, 3, 4, 5, 6].filter((c) => s.pos[c] === sp).map((c) => s.h[c]).sort();
        hs.forEach((h, i) => assert.equal(h, i, `seed ${seed} space ${sp}`));
      }
    }
    assert.ok(s.gameOver, `seed ${seed} did not finish`);
  }
});

test('JS movement matches the original Python Board', (t) => {
  let data;
  try {
    data = JSON.parse(execFileSync('python3', [path.join(__dirname, 'python_parity.py')], { encoding: 'utf8' }));
  } catch (e) {
    t.skip('python3 not available: ' + e.message);
    return;
  }
  const noTiles = new Array(18).fill(0);
  for (const run of data) {
    // Python: racing camels start on cell 0, crazy camels on cell 17. Those start cells are
    // NOT stacks in board.py (no camel_on_top links), so a camel leaves them alone.
    const P = [0, 0, 0, 0, 0, 17, 17];
    const H = [0, 1, 2, 3, 4, 0, 1];
    for (const [camel, steps] of run.moves) {
      const start = P[camel];
      const parked = [];
      if (start === 0 || start === 17) {
        for (let c = 0; c < 7; c++) if (c !== camel && P[c] === start) { parked.push(c); P[c] = 100 + c; }
        H[camel] = 0;
      }
      R.moveUnit(P, H, noTiles, camel, steps);
      for (const c of parked) P[c] = start;
    }
    for (let c = 0; c < 7; c++) if (P[c] === 0 || P[c] === 17) H[c] = 0;
    const cells = {};
    for (let c = 0; c < 7; c++) (cells[P[c]] = cells[P[c]] || []).push(c);
    for (const k of Object.keys(cells)) cells[k].sort((a, b) => H[a] - H[b]);
    assert.deepEqual(cells, Object.fromEntries(Object.entries(run.cells)), `seed ${run.seed}`);
  }
});
