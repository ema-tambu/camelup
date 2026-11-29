/*
 * DUNE DERBY - rules module.
 *
 * Pure game logic, no DOM. Works in the browser (attaches to globalThis.DD.Rules)
 * and in Node (module.exports).
 *
 * Board representation
 * --------------------
 * Camels are integers: 0..4 racing camels, 5 white crazy camel, 6 black crazy camel.
 *   pos[c]  space of camel c (1..16 on the track; >16 crossed the finish clockwise,
 *           <1 carried backwards across the finish line by a crazy camel)
 *   h[c]    height inside the stack on that space (0 = bottom)
 * tiles[s]  0 = no spectator tile, +1 = cheering side, -1 = booing side (s = 1..16)
 *
 * Dice are integers: 0..4 racing dice (same index as the camel), 5 the grey die.
 */
(function (root) {
  'use strict';

  const TRACK = 16;
  const NUM_RACERS = 5;
  const WHITE = 5;
  const BLACK = 6;
  const GREY_DIE = 5;
  const NUM_DICE = 6;
  const DICE_PER_LEG = 5;
  const TICKET_VALUES = [5, 3, 2, 2]; // top of the stack first
  const LADDER = [8, 5, 3, 2, 1];     // payouts for the 1st, 2nd, ... correct finish card
  const START_MONEY = 3;
  const COLOR_NAMES = ['blue', 'green', 'red', 'yellow', 'purple', 'white', 'black'];

  // ---------------------------------------------------------------- RNG
  // mulberry32, state kept as a plain integer inside the game state so that
  // the whole game can be cloned / undone / replayed deterministically.
  function nextRandom(state) {
    let t = (state.rng = (state.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function randInt(state, n) { return Math.floor(nextRandom(state) * n); }

  // ---------------------------------------------------------------- movement core
  /**
   * Move `camel` (and everything on top of it) `steps` spaces in its own direction.
   * Mutates P and H. Handles spectator tiles (cheer: one more space in the camel's
   * direction, on top; boo: one space back, underneath) and crossing the finish line.
   *
   * Returns an integer: bit 0 = crossed the finish line, bits 1.. = space of the
   * spectator tile that was hit (0 if none).
   */
  function moveUnit(P, H, tiles, camel, steps) {
    const dir = camel >= NUM_RACERS ? -1 : 1;
    const from = P[camel];
    const base = H[camel];
    let dest = from + dir * steps;
    let unit = 0;
    let unitSize = 0;
    for (let c = 0; c < 7; c++) {
      if (P[c] === from && H[c] >= base) { unit |= 1 << c; unitSize++; }
    }
    let hit = 0;
    let underneath = false;
    if (dest >= 1 && dest <= TRACK && tiles[dest] !== 0) {
      hit = dest;
      underneath = tiles[dest] < 0;
      dest += dir * tiles[dest];
    }
    const crossed = dest > TRACK || dest < 1;
    if (underneath) {
      for (let c = 0; c < 7; c++) {
        if (!(unit & (1 << c)) && P[c] === dest) H[c] += unitSize;
      }
      for (let c = 0; c < 7; c++) {
        if (unit & (1 << c)) { P[c] = dest; H[c] -= base; }
      }
    } else {
      let top = 0;
      for (let c = 0; c < 7; c++) {
        if (!(unit & (1 << c)) && P[c] === dest) top++;
      }
      for (let c = 0; c < 7; c++) {
        if (unit & (1 << c)) { P[c] = dest; H[c] = H[c] - base + top; }
      }
    }
    return (hit << 1) | (crossed ? 1 : 0);
  }

  /** Is there at least one racing camel sitting (anywhere) above crazy camel c? */
  function carriesRacer(P, H, c) {
    for (let r = 0; r < NUM_RACERS; r++) {
      if (P[r] === P[c] && H[r] > H[c]) return true;
    }
    return false;
  }

  /**
   * Which crazy camel moves when the grey die shows `shown` (WHITE or BLACK).
   * Exceptions from the rulebook:
   *  1. if only one crazy camel carries racing camels, move that one;
   *  2. if one crazy camel sits directly on the other, move the top one.
   */
  function crazyToMove(P, H, shown) {
    const w = carriesRacer(P, H, WHITE);
    const b = carriesRacer(P, H, BLACK);
    if (w && !b) return WHITE;
    if (b && !w) return BLACK;
    if (P[WHITE] === P[BLACK]) {
      if (H[WHITE] === H[BLACK] + 1) return WHITE;
      if (H[BLACK] === H[WHITE] + 1) return BLACK;
    }
    return shown;
  }

  /** Racing camels ordered from leader to last. */
  function ranking(P, H) {
    const r = [0, 1, 2, 3, 4];
    r.sort((a, b) => (P[b] - P[a]) || (H[b] - H[a]));
    return r;
  }

  /** Camels on a space, bottom first. */
  function stackAt(state, space) {
    const out = [];
    for (let c = 0; c < 7; c++) if (state.pos[c] === space) out.push(c);
    out.sort((a, b) => state.h[a] - state.h[b]);
    return out;
  }

  // ---------------------------------------------------------------- game state
  function newGame(opts) {
    const players = opts.players.map((p, i) => ({
      name: p.name || `P${i + 1}`,
      kind: p.kind || 'bot',
      level: p.level || 2,
      money: START_MONEY,
      legTickets: [],
      pyramidTickets: 0,
      finishCards: [true, true, true, true, true],
      tile: null,
    }));
    if (players.length < 2 || players.length > 5) throw new Error('2 to 5 players supported');
    const state = {
      track: TRACK,
      players,
      pos: [0, 0, 0, 0, 0, 0, 0],
      h: [0, 0, 0, 0, 0, 0, 0],
      tiles: new Array(TRACK + 1).fill(0),
      tileOwner: new Array(TRACK + 1).fill(-1),
      ticketStacks: [0, 1, 2, 3, 4].map(() => TICKET_VALUES.slice()),
      pyramidTicketsLeft: DICE_PER_LEG,
      revealed: [],
      winnerPile: [],
      loserPile: [],
      current: 0,
      startPlayer: 0,
      leg: 1,
      turn: 0,
      gameOver: false,
      result: null,
      rng: (opts.seed >>> 0) || 1,
      seed: (opts.seed >>> 0) || 1,
    };
    if (opts.setup) {
      // explicit setup: [{camel, space}] in stacking order (bottom first)
      for (const { camel, space } of opts.setup) placeOnTop(state, camel, space);
    } else {
      // racing camels: roll each racing die, stack in rolling order
      const order = shuffle(state, [0, 1, 2, 3, 4]);
      for (const c of order) placeOnTop(state, c, 1 + randInt(state, 3));
      // crazy camels: grey die twice, 1 -> 16, 2 -> 15, 3 -> 14
      const crazyOrder = randInt(state, 2) ? [WHITE, BLACK] : [BLACK, WHITE];
      for (const c of crazyOrder) placeOnTop(state, c, TRACK + 1 - (1 + randInt(state, 3)));
    }
    return state;
  }

  function placeOnTop(state, camel, space) {
    let top = 0;
    for (let c = 0; c < 7; c++) if (c !== camel && state.pos[c] === space) top++;
    state.pos[camel] = space;
    state.h[camel] = top;
  }

  function shuffle(state, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randInt(state, i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function cloneState(s) {
    return {
      track: s.track,
      players: s.players.map((p) => ({
        name: p.name, kind: p.kind, level: p.level, money: p.money,
        legTickets: p.legTickets.map((t) => ({ color: t.color, value: t.value })),
        pyramidTickets: p.pyramidTickets,
        finishCards: p.finishCards.slice(),
        tile: p.tile ? { space: p.tile.space, side: p.tile.side } : null,
      })),
      pos: s.pos.slice(),
      h: s.h.slice(),
      tiles: s.tiles.slice(),
      tileOwner: s.tileOwner.slice(),
      ticketStacks: s.ticketStacks.map((t) => t.slice()),
      pyramidTicketsLeft: s.pyramidTicketsLeft,
      revealed: s.revealed.map((r) => Object.assign({}, r)),
      winnerPile: s.winnerPile.map((c) => Object.assign({}, c)),
      loserPile: s.loserPile.map((c) => Object.assign({}, c)),
      current: s.current,
      startPlayer: s.startPlayer,
      leg: s.leg,
      turn: s.turn,
      gameOver: s.gameOver,
      result: s.result,
      rng: s.rng,
      seed: s.seed,
      deferFinal: s.deferFinal || false,
    };
  }

  /** Dice still inside the pyramid. */
  function diceInPyramid(state) {
    const out = [];
    for (let d = 0; d < NUM_DICE; d++) {
      if (!state.revealed.some((r) => r.die === d)) out.push(d);
    }
    return out;
  }

  // ---------------------------------------------------------------- legal actions
  /**
   * Actions:
   *  {type:'ticket', color}
   *  {type:'pyramid', outcome?:{die, value, shown?}}   (outcome forced: used by the engine)
   *  {type:'tile', space, side}                         side +1 cheer / -1 boo
   *  {type:'overall', pile:'winner'|'loser', color}
   */
  function legalTileSpaces(state, player) {
    const out = [];
    const own = state.players[player].tile;
    for (let s = 2; s <= TRACK; s++) {
      if (own && own.space === s) continue;
      if (state.tiles[s] !== 0) continue;
      let occupied = false;
      for (let c = 0; c < 7; c++) if (state.pos[c] === s) { occupied = true; break; }
      if (occupied) continue;
      let adjacent = false;
      for (const t of [s - 1, s + 1]) {
        if (t >= 1 && t <= TRACK && state.tiles[t] !== 0 && state.tileOwner[t] !== player) adjacent = true;
      }
      if (adjacent) continue;
      out.push(s);
    }
    return out;
  }

  function legalActions(state) {
    if (state.gameOver) return [];
    const p = state.current;
    const acts = [];
    for (let c = 0; c < NUM_RACERS; c++) {
      if (state.ticketStacks[c].length) acts.push({ type: 'ticket', color: c });
    }
    if (state.pyramidTicketsLeft > 0) acts.push({ type: 'pyramid' });
    for (const s of legalTileSpaces(state, p)) {
      acts.push({ type: 'tile', space: s, side: 1 });
      acts.push({ type: 'tile', space: s, side: -1 });
    }
    const pl = state.players[p];
    for (let c = 0; c < NUM_RACERS; c++) {
      if (pl.finishCards[c]) {
        acts.push({ type: 'overall', pile: 'winner', color: c });
        acts.push({ type: 'overall', pile: 'loser', color: c });
      }
    }
    return acts;
  }

  function isLegal(state, a) {
    return legalActions(state).some((b) => sameAction(a, b));
  }

  function sameAction(a, b) {
    if (a.type !== b.type) return false;
    switch (a.type) {
      case 'ticket': return a.color === b.color;
      case 'pyramid': return true;
      case 'tile': return a.space === b.space && a.side === b.side;
      case 'overall': return a.pile === b.pile && a.color === b.color;
    }
    return false;
  }

  // ---------------------------------------------------------------- applying actions
  /**
   * Apply an action in place. Returns a list of events (for log / animation).
   */
  function applyAction(state, action) {
    if (state.gameOver) throw new Error('game is over');
    const pi = state.current;
    const pl = state.players[pi];
    const events = [];
    switch (action.type) {
      case 'ticket': {
        const stack = state.ticketStacks[action.color];
        if (!stack.length) throw new Error('no ticket left');
        const value = stack.shift();
        pl.legTickets.push({ color: action.color, value });
        events.push({ type: 'ticket', player: pi, color: action.color, value });
        break;
      }
      case 'tile': {
        if (!legalTileSpaces(state, pi).includes(action.space)) throw new Error('illegal tile space');
        if (pl.tile) {
          state.tiles[pl.tile.space] = 0;
          state.tileOwner[pl.tile.space] = -1;
        }
        pl.tile = { space: action.space, side: action.side };
        state.tiles[action.space] = action.side;
        state.tileOwner[action.space] = pi;
        events.push({ type: 'tile', player: pi, space: action.space, side: action.side });
        break;
      }
      case 'overall': {
        if (!pl.finishCards[action.color]) throw new Error('finish card already used');
        pl.finishCards[action.color] = false;
        const pile = action.pile === 'winner' ? state.winnerPile : state.loserPile;
        pile.push({ player: pi, color: action.color });
        events.push({ type: 'overall', player: pi, pile: action.pile, color: action.color });
        break;
      }
      case 'pyramid': {
        if (state.pyramidTicketsLeft <= 0) throw new Error('no pyramid ticket left');
        state.pyramidTicketsLeft--;
        pl.pyramidTickets++;
        let die, value, shown;
        if (action.outcome) {
          ({ die, value, shown } = action.outcome);
        } else {
          const inside = diceInPyramid(state);
          die = inside[randInt(state, inside.length)];
          value = 1 + randInt(state, 3);
          shown = die === GREY_DIE ? (randInt(state, 2) ? BLACK : WHITE) : die;
        }
        const camel = die === GREY_DIE ? crazyToMove(state.pos, state.h, shown) : die;
        const from = state.pos[camel];
        const res = moveUnit(state.pos, state.h, state.tiles, camel, value);
        const crossed = (res & 1) === 1;
        const hit = res >> 1;
        state.revealed.push({ die, value, shown: die === GREY_DIE ? shown : die, moved: camel });
        events.push({ type: 'roll', player: pi, die, value, shown, camel, from, to: state.pos[camel] });
        if (hit) {
          const owner = state.tileOwner[hit];
          state.players[owner].money += 1;
          events.push({ type: 'tileCoin', player: owner, space: hit, side: state.tiles[hit] });
        }
        if (crossed) {
          events.push({ type: 'cross', camel });
          events.push(legScoring(state));
          events.push(finalScoring(state));
          state.turn++;
          return events;
        }
        if (state.revealed.length >= DICE_PER_LEG) {
          events.push(legScoring(state));
          resetLeg(state, (pi + 1) % state.players.length);
          state.turn++;
          state.current = state.startPlayer;
          return events;
        }
        break;
      }
      default:
        throw new Error('unknown action ' + action.type);
    }
    state.turn++;
    state.current = (pi + 1) % state.players.length;
    return events;
  }

  function legScoring(state) {
    const rank = ranking(state.pos, state.h);
    const first = rank[0];
    const second = rank[1];
    const scores = state.players.map((p) => {
      const items = [];
      for (const t of p.legTickets) {
        const amount = t.color === first ? t.value : t.color === second ? 1 : -1;
        items.push({ kind: 'ticket', color: t.color, value: t.value, amount });
      }
      for (let i = 0; i < p.pyramidTickets; i++) items.push({ kind: 'pyramid', amount: 1 });
      const delta = items.reduce((a, b) => a + b.amount, 0);
      const before = p.money;
      p.money = Math.max(0, p.money + delta);
      return { items, delta, before, after: p.money };
    });
    return { type: 'legEnd', leg: state.leg, first, second, scores };
  }

  function resetLeg(state, startPlayer) {
    for (const p of state.players) {
      p.legTickets = [];
      p.pyramidTickets = 0;
      p.tile = null;
    }
    state.tiles.fill(0);
    state.tileOwner.fill(-1);
    state.ticketStacks = [0, 1, 2, 3, 4].map(() => TICKET_VALUES.slice());
    state.pyramidTicketsLeft = DICE_PER_LEG;
    state.revealed = [];
    state.leg++;
    state.startPlayer = startPlayer;
  }

  function finalScoring(state) {
    const rank = ranking(state.pos, state.h);
    const winner = rank[0];
    const loser = rank[NUM_RACERS - 1];
    const detail = { winner: [], loser: [] };
    // deferFinal: used by the engine on its own (partially hidden) view of the game,
    // where finish cards are valued separately.
    const piles = state.deferFinal ? [] : [['winner', state.winnerPile, winner], ['loser', state.loserPile, loser]];
    for (const [pileName, pile, target] of piles) {
      let correct = 0;
      for (const card of pile) {
        let amount;
        if (card.color === target) {
          amount = LADDER[Math.min(correct, LADDER.length - 1)];
          correct++;
        } else {
          amount = -1;
        }
        const p = state.players[card.player];
        p.money = Math.max(0, p.money + amount);
        detail[pileName].push({ player: card.player, color: card.color, amount });
      }
    }
    const best = Math.max(...state.players.map((p) => p.money));
    state.gameOver = true;
    state.result = {
      winnerCamel: winner,
      loserCamel: loser,
      ranking: rank,
      money: state.players.map((p) => p.money),
      winners: state.players.map((p, i) => i).filter((i) => state.players[i].money === best),
    };
    return { type: 'gameEnd', winner, loser, detail, result: state.result };
  }

  // ---------------------------------------------------------------- text
  function colorName(c) { return COLOR_NAMES[c]; }

  function describeAction(a) {
    switch (a.type) {
      case 'ticket': return `Bet ${COLOR_NAMES[a.color]} (leg)`;
      case 'pyramid': return 'Roll the pyramid';
      case 'tile': return `${a.side > 0 ? 'Cheer' : 'Boo'} tile on ${a.space}`;
      case 'overall': return `${a.pile === 'winner' ? 'Overall WIN' : 'Overall LOSE'}: ${COLOR_NAMES[a.color]}`;
    }
    return '?';
  }

  const Rules = {
    TRACK, NUM_RACERS, WHITE, BLACK, GREY_DIE, NUM_DICE, DICE_PER_LEG, TICKET_VALUES, LADDER,
    START_MONEY, COLOR_NAMES,
    nextRandom, randInt, moveUnit, carriesRacer, crazyToMove, ranking, stackAt,
    newGame, cloneState, diceInPyramid, legalTileSpaces, legalActions, isLegal, sameAction,
    applyAction, colorName, describeAction,
  };

  if (typeof module === 'object' && module.exports) module.exports = Rules;
  else (root.DD = root.DD || {}).Rules = Rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
