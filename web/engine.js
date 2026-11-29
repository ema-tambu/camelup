/*
 * DUNE DERBY - decision engine.
 *
 *  - legInfo():   exact enumeration of every way the current leg can still play out
 *                 (which dice come out, in which order, with which value). Gives the
 *                 probability of each camel being 1st / 2nd at the end of the leg, the
 *                 probability that the race ends during this leg, and the expected number
 *                 of camel units landing on each spectator tile.
 *  - gameMC():    Monte Carlo over the rest of the race for overall winner / loser odds.
 *  - decide():    scores every action by expected money ("equity") and looks ahead a few
 *                 plies (max^n search with chance nodes for the pyramid), where every
 *                 player maximises its equity minus the average equity of the others.
 *
 * Bots never peek at hidden information: other players' finish cards are masked out
 * before the search starts.
 */
(function (root) {
  'use strict';
  const R = (typeof module === 'object' && module.exports) ? require('./rules.js') : root.DD.Rules;
  const { TRACK, NUM_RACERS, WHITE, BLACK, GREY_DIE, NUM_DICE, DICE_PER_LEG, LADDER } = R;
  const moveUnit = R.moveUnit;
  const crazyToMove = R.crazyToMove;

  // ------------------------------------------------------------ exact leg enumeration
  const MAXD = 8;
  const PB = []; const HB = [];
  for (let i = 0; i < MAXD; i++) { PB.push(new Int8Array(7)); HB.push(new Int8Array(7)); }
  const TILES = new Int8Array(TRACK + 2);

  function legKey(s) {
    let mask = 0;
    for (const r of s.revealed) mask |= 1 << r.die;
    return s.pos.join(',') + '|' + s.h.join(',') + '|' + s.tiles.join('') + '|' + mask;
  }

  const legCache = new Map();
  const LEG_CACHE_MAX = 20000;
  let leavesCounter = 0;

  function legInfo(s) {
    const key = legKey(s);
    let info = legCache.get(key);
    if (info) return info;
    info = computeLegInfo(s);
    if (legCache.size >= LEG_CACHE_MAX) legCache.delete(legCache.keys().next().value);
    legCache.set(key, info);
    return info;
  }

  function computeLegInfo(s) {
    const first = new Float64Array(NUM_RACERS);
    const second = new Float64Array(NUM_RACERS);
    const winEnd = new Float64Array(NUM_RACERS);
    const loseEnd = new Float64Array(NUM_RACERS);
    const hits = new Float64Array(TRACK + 2);   // expected landings on each existing tile
    const land = new Float64Array(TRACK + 2);   // expected unit landings per space (before tile effects)
    let endProb = 0;
    let leaves = 0;

    for (let c = 0; c < 7; c++) { PB[0][c] = s.pos[c]; HB[0][c] = s.h[c]; }
    TILES.fill(0);
    for (let i = 1; i <= TRACK; i++) TILES[i] = s.tiles[i];
    let mask = 0;
    for (let d = 0; d < NUM_DICE; d++) mask |= 1 << d;
    for (const r of s.revealed) mask &= ~(1 << r.die);
    const drawsLeft = DICE_PER_LEG - s.revealed.length;

    function record(P, H, p, ended) {
      leaves++;
      // find 1st, 2nd and last racing camel
      let a = -1, b = -1, z = -1;
      for (let c = 0; c < NUM_RACERS; c++) {
        if (a < 0 || P[c] > P[a] || (P[c] === P[a] && H[c] > H[a])) { b = a; a = c; }
        else if (b < 0 || P[c] > P[b] || (P[c] === P[b] && H[c] > H[b])) { b = c; }
        if (z < 0 || P[c] < P[z] || (P[c] === P[z] && H[c] < H[z])) z = c;
      }
      first[a] += p; second[b] += p;
      if (ended) { endProb += p; winEnd[a] += p; loseEnd[z] += p; }
    }

    function step(d, camel, value, p, m, left) {
      const P = PB[d + 1], H = HB[d + 1];
      P.set(PB[d]); H.set(HB[d]);
      const dest = P[camel] + (camel >= NUM_RACERS ? -value : value);
      if (dest >= 1 && dest <= TRACK) land[dest] += p;
      const res = moveUnit(P, H, TILES, camel, value);
      if (res > 1) hits[res >> 1] += p;
      if (res & 1) record(P, H, p, true);
      else if (left === 0) record(P, H, p, false);
      else rec(d + 1, m, left, p);
    }

    function rec(d, m, left, p) {
      let n = 0;
      for (let x = m; x; x &= x - 1) n++;
      const pd = p / n;
      for (let die = 0; die < NUM_DICE; die++) {
        if (!(m & (1 << die))) continue;
        const m2 = m & ~(1 << die);
        if (die !== GREY_DIE) {
          for (let v = 1; v <= 3; v++) step(d, die, v, pd / 3, m2, left - 1);
        } else {
          const cw = crazyToMove(PB[d], HB[d], WHITE);
          const cb = crazyToMove(PB[d], HB[d], BLACK);
          if (cw === cb) {
            for (let v = 1; v <= 3; v++) step(d, cw, v, pd / 3, m2, left - 1);
          } else {
            for (let v = 1; v <= 3; v++) {
              step(d, cw, v, pd / 6, m2, left - 1);
              step(d, cb, v, pd / 6, m2, left - 1);
            }
          }
        }
      }
    }

    if (drawsLeft <= 0) record(PB[0], HB[0], 1, false);
    else rec(0, mask, drawsLeft, 1);
    leavesCounter += leaves;
    return { first, second, winEnd, loseEnd, endProb, hits, land, leaves };
  }

  // ------------------------------------------------------------ Monte Carlo race
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Overall winner / loser probabilities by simulating dice until a camel crosses the line.
   * Spectator tiles of the current leg are honoured; future legs assume no tiles.
   */
  function gameMC(s, sims, seed) {
    const rand = makeRng(seed);
    const win = new Float64Array(NUM_RACERS);
    const lose = new Float64Array(NUM_RACERS);
    const P = new Int8Array(7), H = new Int8Array(7);
    const tiles = new Int8Array(TRACK + 2);
    const noTiles = new Int8Array(TRACK + 2);
    let startMask = 0;
    for (let d = 0; d < NUM_DICE; d++) startMask |= 1 << d;
    for (const r of s.revealed) startMask &= ~(1 << r.die);
    const startLeft = DICE_PER_LEG - s.revealed.length;
    const dice = new Int8Array(NUM_DICE);
    let legsTotal = 0;
    for (let i = 1; i <= TRACK; i++) tiles[i] = s.tiles[i];
    for (let k = 0; k < sims; k++) {
      for (let c = 0; c < 7; c++) { P[c] = s.pos[c]; H[c] = s.h[c]; }
      let m = startMask, left = startLeft, t = tiles, legs = 0;
      for (let guard = 0; guard < 500; guard++) {
        if (left === 0) { m = (1 << NUM_DICE) - 1; left = DICE_PER_LEG; t = noTiles; legs++; }
        let n = 0;
        for (let d = 0; d < NUM_DICE; d++) if (m & (1 << d)) dice[n++] = d;
        const die = dice[(rand() * n) | 0];
        const v = 1 + ((rand() * 3) | 0);
        const camel = die === GREY_DIE ? crazyToMove(P, H, rand() < 0.5 ? WHITE : BLACK) : die;
        m &= ~(1 << die); left--;
        if (moveUnit(P, H, t, camel, v) & 1) {
          const rk = R.ranking(P, H);
          win[rk[0]]++; lose[rk[NUM_RACERS - 1]]++;
          break;
        }
      }
      legsTotal += legs;
    }
    for (let c = 0; c < NUM_RACERS; c++) { win[c] /= sims; lose[c] /= sims; }
    return { win, lose, expLegs: legsTotal / sims, sims };
  }

  // ------------------------------------------------------------ equity
  function binom(n, k) {
    let r = 1;
    for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
    return r;
  }
  function ladderAt(i) { return LADDER[Math.min(i, LADDER.length - 1)]; }

  /**
   * Expected value of a finish card of `color` placed at index `k` of `pile`.
   *   pc: probability the card is correct
   *   q:  probability that an earlier card whose colour we cannot see is also `color`
   */
  function finishCardEV(pile, k, color, pc, q, ctx) {
    let known = 0, unknown = 0;
    for (let i = 0; i < k; i++) {
      const c = pile[i];
      if (c.color < 0) unknown++;
      else if (c.color === color) known++;
    }
    let eWin = 0;
    for (let j = 0; j <= unknown; j++) {
      eWin += binom(unknown, j) * Math.pow(q, j) * Math.pow(1 - q, unknown - j) * ladderAt(known + j);
    }
    return pc * eWin - (1 - pc);
  }

  function ticketEV(info, color, value) {
    const p1 = info.first[color], p2 = info.second[color];
    return value * p1 + p2 - (1 - p1 - p2);
  }

  /** Probability that `color` wins/loses the whole race, as seen in state s. */
  function overallProb(ctx, s, pile, color) {
    if (s.gameOver) {
      return pile === 'winner' ? (s.result.winnerCamel === color ? 1 : 0) : (s.result.loserCamel === color ? 1 : 0);
    }
    return pile === 'winner' ? ctx.mc.win[color] : ctx.mc.lose[color];
  }

  /**
   * Value of still holding the finish card of `color`: it can be played later, with
   * better information. Roughly the payout of a late correct card (~2.5) times the chance
   * that colour ends up winner or loser, fading out as the race approaches its end.
   */
  function cardOptionValue(ctx, s, color) {
    if (s.gameOver) return 0;
    const fade = Math.max(0, Math.min(1, ctx.mc.expLegs / ctx.optionFadeLegs));
    return ctx.optionPayout * (ctx.mc.win[color] + ctx.mc.lose[color]) * fade;
  }

  /**
   * Leaf "quiescence": players will grab every leg ticket worth more than the +1 of the
   * pyramid in turn order, so the value of being early in the turn order is counted the
   * same way whatever the search depth (no horizon effect around the end of a leg).
   */
  function rushTickets(s, info, vec) {
    const n = s.players.length;
    const ptr = [0, 0, 0, 0, 0];
    let p = s.current;
    for (let k = 0; k < 20; k++) {
      let best = 1, bc = -1;
      for (let c = 0; c < NUM_RACERS; c++) {
        const st = s.ticketStacks[c];
        if (ptr[c] < st.length) {
          const v = ticketEV(info, c, st[ptr[c]]);
          if (v > best) { best = v; bc = c; }
        }
      }
      if (bc < 0) break;
      vec[p] += best;
      ptr[bc]++;
      p = (p + 1) % n;
    }
  }

  /** Expected final money for every player, as far as the observer can tell. */
  function equities(ctx, s, infoHint, noRush) {
    const info = s.gameOver ? null : (infoHint || legInfo(s));
    const out = new Float64Array(s.players.length);
    for (let i = 0; i < s.players.length; i++) {
      const p = s.players[i];
      let e = p.money + p.pyramidTickets;
      if (s.gameOver) {
        // leg scoring has already been applied by the rules
        e = p.money;
      } else {
        for (const t of p.legTickets) e += ticketEV(info, t.color, t.value);
        if (p.tile) e += info.hits[p.tile.space];
      }
      for (const [name, pile] of [['winner', s.winnerPile], ['loser', s.loserPile]]) {
        for (let k = 0; k < pile.length; k++) {
          const card = pile[k];
          if (card.player !== i || card.color < 0) continue;
          const pc = overallProb(ctx, s, name, card.color);
          const q = name === 'winner' ? ctx.mc.win[card.color] : ctx.mc.lose[card.color];
          e += finishCardEV(pile, k, card.color, pc, q, ctx);
        }
      }
      // every player values the finish cards still in hand (for opponents the view only
      // knows whether they hold any, so this is a constant that cancels out except when
      // they spend a card in the search)
      for (let c = 0; c < NUM_RACERS; c++) if (p.finishCards[c]) e += cardOptionValue(ctx, s, c);
      out[i] = e;
    }
    if (!s.gameOver && !noRush) rushTickets(s, info, out);
    return out;
  }

  /** Player i's equity minus the average equity of the other players. */
  function utility(vec, i, ctx) {
    if (vec.length < 2 || (ctx && ctx.selfish)) return vec[i];
    let sum = 0;
    for (let j = 0; j < vec.length; j++) if (j !== i) sum += vec[j];
    return vec[i] - sum / (vec.length - 1);
  }

  // ------------------------------------------------------------ search
  /** All possible results of rolling the pyramid, with probabilities. */
  function pyramidOutcomes(s) {
    const inside = R.diceInPyramid(s);
    const n = inside.length;
    const out = [];
    for (const die of inside) {
      if (die !== GREY_DIE) {
        for (let v = 1; v <= 3; v++) out.push({ outcome: { die, value: v, shown: die }, p: 1 / (3 * n) });
      } else {
        const cw = crazyToMove(s.pos, s.h, WHITE);
        const cb = crazyToMove(s.pos, s.h, BLACK);
        for (let v = 1; v <= 3; v++) {
          if (cw === cb) out.push({ outcome: { die, value: v, shown: WHITE }, p: 1 / (3 * n) });
          else {
            out.push({ outcome: { die, value: v, shown: WHITE }, p: 1 / (6 * n) });
            out.push({ outcome: { die, value: v, shown: BLACK }, p: 1 / (6 * n) });
          }
        }
      }
    }
    return out;
  }

  /** Quick, one-ply estimate of an action's value for the mover (used to prune inner nodes). */
  function quickValue(ctx, s, info, a) {
    const me = s.current;
    switch (a.type) {
      case 'ticket': return ticketEV(info, a.color, s.ticketStacks[a.color][0]);
      case 'pyramid': return 1;
      case 'tile': return info.land[a.space];
      case 'overall': {
        const pile = a.pile === 'winner' ? s.winnerPile : s.loserPile;
        const pc = overallProb(ctx, s, a.pile, a.color);
        return finishCardEV(pile, pile.length, a.color, pc, pc, ctx);
      }
    }
    return 0;
  }

  /** Candidate actions. At the root everything sensible is considered, deeper we prune. */
  function candidates(ctx, s, info, isRoot) {
    const all = R.legalActions(s);
    const tickets = all.filter((a) => a.type === 'ticket');
    const pyr = all.filter((a) => a.type === 'pyramid');
    let tiles = all.filter((a) => a.type === 'tile' && info.land[a.space] > 1e-9);
    const overall = all.filter((a) => a.type === 'overall');
    // tile spots ranked by how often a camel unit lands there
    const spots = [...new Set(tiles.map((a) => a.space))].sort((x, y) => info.land[y] - info.land[x]);
    const keep = new Set(spots.slice(0, isRoot ? ctx.rootTileSpots : 2));
    tiles = tiles.filter((a) => keep.has(a.space) && (isRoot || a.side > 0));
    if (!isRoot) {
      // a tile move must be worth something, otherwise bots could stall forever by
      // shuffling their tiles instead of rolling
      const own = s.players[s.current].tile;
      const ownHits = own ? info.hits[own.space] : 0;
      tiles = tiles.filter((a) => info.land[a.space] - ownHits >= ctx.minTileGain);
    }
    let ov = overall;
    if (!isRoot) {
      const scored = overall.map((a) => ({ a, v: quickValue(ctx, s, info, a) }));
      ov = [];
      for (const pile of ['winner', 'loser']) {
        const best = scored.filter((x) => x.a.pile === pile).sort((x, y) => y.v - x.v)[0];
        if (best && best.v > 0) ov.push(best.a);
      }
    }
    return tickets.concat(pyr, tiles, ov);
  }

  /**
   * Expected equity vector after `a` is played in s and `depth` more plies are searched.
   * approxTile: evaluate a tile placement without re-enumerating the leg (inner nodes).
   */
  function valueOf(ctx, s, a, depth, parentInfo, approxTile, trace) {
    if (a.type === 'pyramid') {
      const vec = new Float64Array(s.players.length);
      for (const { outcome, p } of pyramidOutcomes(s)) {
        const child = R.cloneState(s);
        R.applyAction(child, { type: 'pyramid', outcome });
        const v = evalNode(ctx, child, depth, null, null);
        for (let i = 0; i < vec.length; i++) vec[i] += p * v[i];
      }
      return vec;
    }
    const child = R.cloneState(s);
    R.applyAction(child, a);
    let hint = null;
    if (a.type === 'tile' && approxTile) {
      hint = Object.assign({}, parentInfo, { hits: Float64Array.from(parentInfo.land) });
      if (s.players[s.current].tile) hint.hits[s.players[s.current].tile.space] = 0;
    } else if (a.type !== 'tile') {
      hint = parentInfo; // tickets / finish cards do not change the dice odds
    }
    return evalNode(ctx, child, depth, hint, trace);
  }

  function evalNode(ctx, s, depth, hint, trace) {
    ctx.nodes++;
    if (depth <= 0 || s.gameOver) return equities(ctx, s, hint, ctx.noRush);
    const info = hint || legInfo(s);
    const mover = s.current;
    let best = null, bestU = -Infinity, bestA = null;
    for (const a of candidates(ctx, s, info, false)) {
      const v = valueOf(ctx, s, a, depth - 1, info, true, null);
      const u = utility(v, mover, ctx);
      if (u > bestU + 1e-12) { bestU = u; best = v; bestA = a; }
    }
    if (trace) { trace.reply = bestA; trace.replyPlayer = mover; }
    return best || equities(ctx, s, info);
  }

  /**
   * Copy of the state as player `me` sees it: the colours of other players' finish cards
   * are hidden (on the piles and in their hands: we only know how many they still hold).
   */
  function viewFor(s, me) {
    const v = R.cloneState(s);
    for (const pile of [v.winnerPile, v.loserPile]) {
      for (const c of pile) if (c.player !== me) c.color = -1;
    }
    v.players.forEach((p, i) => {
      if (i !== me) {
        const any = p.finishCards.some(Boolean);
        p.finishCards = p.finishCards.map(() => any);
      }
    });
    v.deferFinal = true;
    return v;
  }

  const DEFAULTS = { mcSims: 20000, rootTileSpots: 8, optionPayout: 2.5, optionFadeLegs: 3, minTileGain: 0.05 };

  /**
   * Choose an action for the current player.
   * Returns { action, ranked:[{action, ev, score, reply}], leg, race, stats }.
   *   ev:    expected money gained by the action itself (one ply)
   *   score: gain in (own equity - average opponent equity) after the lookahead
   */
  function decide(state, options) {
    const opts = Object.assign({}, DEFAULTS, options || {});
    const me = state.current;
    const depth = opts.depth || state.players[me].level || 2;
    const t0 = Date.now();
    leavesCounter = 0;
    const view = viewFor(state, me);
    const ctx = Object.assign({ nodes: 0, observer: me }, opts);
    ctx.mc = gameMC(view, opts.mcSims, (state.rng ^ 0x5bd1e995) >>> 0);
    const info = legInfo(view);
    const base = equities(ctx, view, info);
    const baseU = utility(base, me, ctx);
    const base0 = equities(ctx, view, info, true);
    const ranked = [];
    for (const a of candidates(ctx, view, info, true)) {
      // immediate expected gain of the action alone (no lookahead, no ticket rush)
      ctx.noRush = true;
      const v0 = valueOf(ctx, view, a, 0, info, false, null);
      ctx.noRush = false;
      // anti-stall: never place / move a spectator tile that is (almost) worthless
      if (a.type === 'tile' && v0[me] - base0[me] < ctx.minTileGain) continue;
      const v1 = valueOf(ctx, view, a, 0, info, false, null);
      const trace = {};
      const vd = depth > 1 ? valueOf(ctx, view, a, depth - 1, info, false, trace) : v1;
      ranked.push({
        action: a,
        ev: v0[me] - base0[me],
        detail: actionDetail(ctx, view, a, info),
        score: utility(vd, me, ctx) - baseU,
        reply: trace.reply || null,
        replyPlayer: trace.replyPlayer,
      });
    }
    ranked.sort((x, y) => (y.score - x.score) || (y.ev - x.ev));
    return {
      player: me,
      depth,
      action: ranked[0].action,
      ranked,
      leg: info,
      race: ctx.mc,
      stats: { ms: Date.now() - t0, nodes: ctx.nodes, leaves: leavesCounter },
    };
  }

  /** Numbers behind an action, for the explanation shown in the UI. */
  function actionDetail(ctx, s, a, info) {
    const d = {};
    if (a.type === 'ticket') {
      d.value = s.ticketStacks[a.color][0];
      d.p1 = info.first[a.color];
      d.p2 = info.second[a.color];
    } else if (a.type === 'tile') {
      const child = R.cloneState(s);
      R.applyAction(child, a);
      d.coins = legInfo(child).hits[a.space];
    } else if (a.type === 'overall') {
      const pile = a.pile === 'winner' ? s.winnerPile : s.loserPile;
      d.p = a.pile === 'winner' ? ctx.mc.win[a.color] : ctx.mc.lose[a.color];
      d.ahead = pile.length;
      d.cardEV = finishCardEV(pile, pile.length, a.color, d.p, d.p, ctx);
      d.option = cardOptionValue(ctx, s, a.color);
    } else if (a.type === 'pyramid') {
      d.endsLeg = s.revealed.length === DICE_PER_LEG - 1;
    }
    return d;
  }

  /** Odds for display only (no decision). */
  function analyse(state) {
    const view = R.cloneState(state);
    return { leg: legInfo(view), race: gameMC(view, DEFAULTS.mcSims, (state.rng ^ 0x1234567) >>> 0) };
  }

  const Engine = {
    legInfo, computeLegInfo, gameMC, equities, utility, decide, analyse, pyramidOutcomes,
    ticketEV, finishCardEV, viewFor, legCache,
  };
  if (typeof module === 'object' && module.exports) module.exports = Engine;
  else (root.DD = root.DD || {}).Engine = Engine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
