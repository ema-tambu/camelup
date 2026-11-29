// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../web/rules.js');
const E = require('../web/engine.js');

/** Play the rest of the leg with the real rules (random dice) and report 1st/2nd. */
function simulateLeg(state, n) {
  const first = new Array(5).fill(0), second = new Array(5).fill(0);
  const hits = new Array(17).fill(0);
  let ended = 0;
  for (let i = 0; i < n; i++) {
    const s = R.cloneState(state);
    s.rng = (i * 2654435761) >>> 0 || 1;
    const leg = s.leg;
    let rank = null;
    while (true) {
      const ev = R.applyAction(s, { type: 'pyramid' });
      for (const e of ev) if (e.type === 'tileCoin') hits[e.space]++;
      const legEnd = ev.find((e) => e.type === 'legEnd');
      if (legEnd) { rank = [legEnd.first, legEnd.second]; if (s.gameOver) ended++; break; }
      if (s.leg !== leg) break;
    }
    first[rank[0]]++; second[rank[1]]++;
  }
  return { first: first.map((x) => x / n), second: second.map((x) => x / n), hits: hits.map((x) => x / n), endProb: ended / n };
}

function withStacks(stacks, tiles = {}) {
  const setup = [];
  for (const [space, camels] of Object.entries(stacks)) for (const camel of camels) setup.push({ camel, space: Number(space) });
  const s = R.newGame({ players: [{}, {}, {}], seed: 3, setup });
  for (const [space, side] of Object.entries(tiles)) { s.tiles[space] = side; s.tileOwner[space] = 0; }
  return s;
}

test('start of a leg has 320,760 distinct outcomes and probabilities sum to 1', () => {
  const s = R.newGame({ players: [{}, {}], seed: 11 });
  const info = E.computeLegInfo(s);
  assert.equal(info.leaves, 320760);
  const sum = (a) => Array.from(a).reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum(info.first) - 1) < 1e-9);
  assert.ok(Math.abs(sum(info.second) - 1) < 1e-9);
});

test('exact leg odds agree with random play of the real rules', () => {
  const cases = [
    R.newGame({ players: [{}, {}, {}], seed: 5 }),
    withStacks({ 3: [0, 1], 4: [2], 6: [3, 5, 4], 8: [6] }, { 5: 1, 9: -1 }),
    withStacks({ 13: [0, 1, 2], 15: [3], 14: [4], 2: [5], 16: [6] }, { 16: 1 }), // race likely ends this leg
    withStacks({ 7: [5, 0, 6, 1], 9: [2, 3, 4] }, { 6: -1 }),                 // crazy camel exceptions
  ];
  const N = 40000;
  for (const s of cases) {
    const exact = E.computeLegInfo(s);
    const sim = simulateLeg(s, N);
    const tol = 4 * Math.sqrt(0.25 / N) + 1e-3;
    for (let c = 0; c < 5; c++) {
      assert.ok(Math.abs(exact.first[c] - sim.first[c]) < tol, `first ${c}: ${exact.first[c]} vs ${sim.first[c]}`);
      assert.ok(Math.abs(exact.second[c] - sim.second[c]) < tol, `second ${c}: ${exact.second[c]} vs ${sim.second[c]}`);
    }
    assert.ok(Math.abs(exact.endProb - sim.endProb) < tol, `end ${exact.endProb} vs ${sim.endProb}`);
    for (let sp = 1; sp <= 16; sp++) {
      if (s.tiles[sp]) assert.ok(Math.abs(exact.hits[sp] - sim.hits[sp]) < 4 * tol, `hits ${sp}: ${exact.hits[sp]} vs ${sim.hits[sp]}`);
    }
  }
});

test('mid-leg enumeration only uses the dice left in the pyramid', () => {
  const s = R.newGame({ players: [{}, {}, {}], seed: 9 });
  R.applyAction(s, { type: 'pyramid', outcome: { die: 0, value: 3, shown: 0 } });
  R.applyAction(s, { type: 'pyramid', outcome: { die: 1, value: 1, shown: 1 } });
  const exact = E.computeLegInfo(s);
  const sim = simulateLeg(s, 30000);
  for (let c = 0; c < 5; c++) assert.ok(Math.abs(exact.first[c] - sim.first[c]) < 0.015);
});

test('a camel that cannot be caught has probability 1 to lead', () => {
  const s = withStacks({ 1: [0, 1, 2, 3], 12: [4], 14: [5], 16: [6] });
  s.revealed = [0, 1, 2, 3].map((d) => ({ die: d, value: 1, shown: d, moved: d })); // only purple and grey left, one draw
  s.pyramidTicketsLeft = 1;
  const info = E.computeLegInfo(s);
  assert.ok(Math.abs(info.first[4] - 1) < 1e-12);
});

test('pyramid outcomes are a probability distribution', () => {
  const s = withStacks({ 7: [5, 0, 6, 1], 9: [2, 3, 4] });
  const tot = E.pyramidOutcomes(s).reduce((a, o) => a + o.p, 0);
  assert.ok(Math.abs(tot - 1) < 1e-12);
});

test('bots take an obvious leg ticket and never use hidden cards', () => {
  // purple far ahead, last die of the leg about to be rolled: the purple 5 is worth ~5
  const s = withStacks({ 1: [0, 1, 2, 3], 12: [4], 14: [5], 16: [6] });
  s.revealed = [0, 1, 2, 3].map((d) => ({ die: d, value: 1, shown: d, moved: d }));
  s.pyramidTicketsLeft = 1;
  s.winnerPile = [{ player: 1, color: 4 }];
  const dec = E.decide(s, { depth: 2, mcSims: 2000 });
  assert.deepEqual(dec.action, { type: 'ticket', color: 4 });
  const view = E.viewFor(s, 0);
  assert.equal(view.winnerPile[0].color, -1);
  assert.equal(s.winnerPile[0].color, 4);
});

test('ticket EV formula', () => {
  const info = { first: [0.5, 0, 0, 0, 0], second: [0.3, 0, 0, 0, 0] };
  assert.ok(Math.abs(E.ticketEV(info, 0, 5) - (2.5 + 0.3 - 0.2)) < 1e-12);
});

test('bot-only games run to the end at every level', () => {
  for (const level of [1, 2]) {
    const s = R.newGame({ players: [{ level }, { level }, { level }], seed: 100 + level });
    let n = 0;
    while (!s.gameOver && n++ < 300) R.applyAction(s, E.decide(s, { mcSims: 3000 }).action);
    assert.ok(s.gameOver);
  }
});
