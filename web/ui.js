/*
 * DUNE DERBY - user interface.
 * Bots propose a move together with the full ranking of what they considered; you
 * approve it (Enter), pick another row / any other action (override), or let them run
 * on auto-play.
 */
(function () {
  'use strict';
  const { Rules: R, Engine: E, Sprites: S } = window.DD;

  const NAMES = ['BLUE', 'GREEN', 'RED', 'YELLOW', 'PURPLE', 'WHITE', 'BLACK'];
  const CC = S.CAMEL_COLORS;
  const CELL = 112;
  const PLAYER_COLORS = ['#73eff7', '#feae34', '#f77b6b', '#a7f070', '#c9a0f0'];
  const LEVELS = { 1: 'L1 greedy', 2: 'L2 lookahead', 3: 'L3 deep' };
  const SPEEDS = [['slow', 2500], ['normal', 1200], ['fast', 450], ['turbo', 0]];

  const $ = (id) => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
    return e;
  }
  function pixText(str, scale, color, shadow) {
    const t = S.text(str, color, shadow);
    return h('img', { src: t.url, width: t.w * scale, height: t.h * scale, alt: str });
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pct = (x) => `${(100 * x).toFixed(0)}%`;
  const sgn = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;
  const cls = (x) => (x > 0.005 ? 'pos' : x < -0.005 ? 'neg' : '');
  const chip = (c) => h('span', { class: 'chipc', style: `background:${CC[c].b}` });

  // ------------------------------------------------------------------ engine runner
  // Uses a Web Worker when the bundled page embeds the engine source (dist build),
  // otherwise runs on the main thread.
  const engine = (() => {
    let worker = null;
    if (window.DD_WORKER_SRC) {
      try {
        const code = window.DD_WORKER_SRC + `
          self.onmessage = (e) => {
            const { id, state, opts } = e.data;
            try { postMessage({ id, d: self.DD.Engine.decide(state, opts) }); }
            catch (err) { postMessage({ id, error: String((err && err.stack) || err) }); }
          };`;
        worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      } catch (e) { worker = null; }
    }
    const pending = new Map();
    let seq = 0;
    if (worker) {
      worker.onmessage = (e) => {
        const p = pending.get(e.data.id);
        pending.delete(e.data.id);
        if (!p) return;
        if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data.d);
      };
      worker.onerror = (e) => console.error('engine worker', e);
    }
    return {
      worker: !!worker,
      decide(state, opts) {
        if (worker) {
          return new Promise((resolve, reject) => {
            const id = ++seq;
            pending.set(id, { resolve, reject });
            worker.postMessage({ id, state, opts });
          });
        }
        return new Promise((resolve, reject) => setTimeout(() => {
          try { resolve(E.decide(state, opts)); } catch (err) { reject(err); }
        }, 40));
      },
    };
  })();

  // ------------------------------------------------------------------ app state
  const params = new URLSearchParams(location.search);
  const app = {
    game: null,
    history: [],
    log: [],
    decision: null,
    reqId: 0,
    auto: params.get('auto') === '1',
    delay: params.has('speed') ? Number(params.get('speed')) : 1200,
    selected: null,
    showAll: false,
    showPad: false,
    tilePick: null,
    godView: true,
    hints: true,
    animating: false,
    timer: null,
    config: null,
    lastGameEnd: null,
  };

  const DEFAULT_CONFIG = {
    seats: [
      { name: 'Player 1', kind: 'bot', level: 2 },
      { name: 'Player 2', kind: 'bot', level: 1 },
      { name: 'Player 3', kind: 'bot', level: 3 },
    ],
    seed: 0,
  };

  // ------------------------------------------------------------------ board geometry
  function cellXY(space) {
    if (space <= 5) return [space - 1, 0];
    if (space <= 9) return [4, space - 5];
    if (space <= 13) return [4 - (space - 9), 4];
    return [0, 4 - (space - 13)];
  }
  // camels that crossed the finish line are drawn just past it (and highlighted)
  const displaySpace = (pos) => (pos > 16 ? 1 : pos < 1 ? 16 : pos);
  function facesLeft(space, camel) {
    const backSide = space >= 10; // bottom row and left column run right-to-left / upwards
    return camel >= 5 ? !backSide : backSide;
  }

  // ------------------------------------------------------------------ static board
  const camelEls = [];
  function buildBoard() {
    const b = $('board');
    b.innerHTML = '';
    for (let s = 1; s <= 16; s++) {
      const [x, y] = cellXY(s);
      const light = s % 2 === 0;
      const tex = S.sandTexture(light ? '#e8b878' : '#d9a066', light ? '#d9a066' : '#c98f5a');
      const cell = h('div', {
        class: 'cell', id: `cell${s}`,
        style: `left:${x * CELL}px;top:${y * CELL}px;background:url(${tex});background-size:64px 64px`,
        onclick: () => onCellClick(s),
      }, h('span', { class: 'num' }, pixText(String(s), 3, '#5d3b2a')));
      b.append(cell);
    }
    b.append(h('div', { id: 'finish', title: 'finish line (between space 16 and space 1)', style: `background-image:url(${S.checker()})` }));
    b.append(h('div', { id: 'center', style: `background:url(${S.sandTexture('#c98f5a', '#b86f50')});background-size:64px 64px` }));
    camelEls.length = 0;
    for (let c = 0; c < 7; c++) {
      const img = h('img', { class: 'camel', alt: NAMES[c] });
      camelEls.push(img);
      b.append(img);
    }
  }

  function placeCamels(P, H) {
    const counts = {};
    for (let c = 0; c < 7; c++) {
      const s = displaySpace(P[c]);
      counts[s] = Math.max(counts[s] || 0, H[c] + 1);
    }
    for (let c = 0; c < 7; c++) {
      const s = displaySpace(P[c]);
      const [x, y] = cellXY(s);
      const n = counts[s];
      const off = n > 1 ? Math.min(17, (CELL - 58) / (n - 1)) : 0;
      const el = camelEls[c];
      const src = S.camel(c, facesLeft(s, c));
      if (el.getAttribute('src') !== src) el.src = src;
      el.style.left = `${x * CELL + (CELL - 48) / 2 + (c >= 5 ? 6 : 0)}px`;
      el.style.top = `${y * CELL + CELL - 47 - H[c] * off}px`;
      el.style.zIndex = 10 + H[c];
      el.classList.toggle('crossed', P[c] > 16 || P[c] < 1);
    }
  }

  function renderCells() {
    const g = app.game;
    const humanTurn = !g.gameOver && g.players[g.current].kind === 'human';
    const legal = (humanTurn || app.showPad) && !g.gameOver ? new Set(R.legalTileSpaces(g, g.current)) : new Set();
    for (let s = 1; s <= 16; s++) {
      const cell = $(`cell${s}`);
      cell.querySelector('.tileimg')?.remove();
      if (g.tiles[s]) {
        const owner = g.tileOwner[s];
        cell.append(h('img', { class: 'tileimg', src: S.tile(g.tiles[s], PLAYER_COLORS[owner]), title: `${g.players[owner].name}'s ${g.tiles[s] > 0 ? 'cheering' : 'booing'} tile` }));
      }
      cell.classList.toggle('legal', legal.has(s) && app.tilePick == null);
      cell.classList.toggle('picked', app.tilePick === s);
    }
  }

  function renderCenter() {
    const g = app.game;
    const c = $('center');
    c.innerHTML = '';
    // ticket stacks
    const stacks = h('div', { class: 'stacks' });
    for (let col = 0; col < 5; col++) {
      const st = g.ticketStacks[col];
      const top = st[0];
      const t = h('div', { class: `ticket${top ? '' : ' empty'}`, style: `background:${CC[col].b}`, title: `${NAMES[col]} tickets left: ${st.join(', ') || 'none'}` },
        top ? pixText(String(top), 3, col === 3 ? '#1a1020' : '#ffffff') : null);
      stacks.append(h('div', { class: 'tstack' }, t, h('span', { class: 'left' }, `×${st.length}`)));
    }
    c.append(stacks);
    // pyramid + pyramid tickets
    const pt = h('div', { class: 'ptickets', title: 'pyramid tickets left' });
    for (let i = 0; i < 5; i++) pt.append(h('img', { src: S.pyramidTicket(i >= g.pyramidTicketsLeft) }));
    c.append(h('div', { class: 'pyrzone' }, h('img', { class: 'pyr', id: 'pyr', src: S.pyramid(), alt: 'pyramid' }), pt));
    // dice tents
    const tents = h('div', { class: 'tents' });
    for (let i = 0; i < 5; i++) {
      const r = g.revealed[i];
      tents.append(h('div', { class: 'tent' }, r ? h('img', { src: S.die(r.die, r.value, r.shown), title: `${r.die === 5 ? (r.shown === 6 ? 'grey die (black)' : 'grey die (white)') : NAMES[r.die]} ${r.value}` }) : null));
    }
    c.append(tents);
    // overall piles
    const pile = (label, cards) => {
      const box = h('div', { class: 'cards' });
      cards.forEach((card) => {
        const show = app.godView || g.players[card.player].kind === 'human';
        box.append(h('div', {
          class: `fcard${show ? '' : ' back'}`,
          style: show ? `background:${CC[card.color].b}` : '',
          title: show ? `${g.players[card.player].name}: ${NAMES[card.color]}` : `${g.players[card.player].name}: hidden`,
        }));
      });
      return h('div', { class: 'pile' }, box, pixText(`${label} ${cards.length}`, 2, '#1a1020'));
    };
    c.append(h('div', { class: 'piles' }, pile('WIN', g.winnerPile), pile('LOSE', g.loserPile)));
  }

  // ------------------------------------------------------------------ side panels
  function renderHeader() {
    const g = app.game;
    const p = g.players[g.current];
    $('turn').innerHTML = '';
    $('turn').append(
      'LEG ', h('b', {}, g.leg), ' · TURN ', h('b', {}, g.turn + 1), ' · ',
      g.gameOver ? h('b', {}, 'RACE OVER') : h('span', {}, '▶ ', h('b', { style: `color:${PLAYER_COLORS[g.current]}` }, p.name), ` (${p.kind === 'bot' ? 'bot ' + LEVELS[p.level] : 'human'})`),
      engine.worker ? '' : h('span', { class: 'hint', title: 'open the bundled dist/index.html to run the engine in a worker' }, '  · engine on main thread'),
    );
  }

  function renderPlayers() {
    const g = app.game;
    const box = $('players');
    box.innerHTML = '';
    g.players.forEach((p, i) => {
      const hidden = !app.godView && p.kind !== 'human';
      const tickets = h('div', { class: 'row' }, 'leg:',
        p.legTickets.length ? p.legTickets.map((t) => h('span', { class: 'mini', style: `background:${CC[t.color].b}`, title: `${NAMES[t.color]} ${t.value}` }, t.value)) : ' —');
      const pyr = h('div', { class: 'row' }, 'pyramid:', p.pyramidTickets ? Array.from({ length: p.pyramidTickets }, () => h('img', { src: S.pyramidTicket(false), style: 'width:14px;height:14px' })) : ' —',
        p.tile ? h('span', { style: 'margin-left:6px' }, `tile@${p.tile.space}${p.tile.side > 0 ? '+' : '−'}`) : '');
      // finish cards: one per colour, spent on RACE WIN / RACE LAST bets. Which colours an
      // opponent has spent is secret, so for them we only show how many cards are left.
      const left = p.finishCards.filter(Boolean).length;
      const cards = h('div', { class: 'row', title: hidden
        ? `${left} race-bet card(s) left. Which colours were bet is secret.`
        : 'Race-bet cards: one per colour, spent on RACE WIN / RACE LAST bets (faded = already bet)' }, 'race:',
        hidden
          ? (left ? Array.from({ length: left }, () => h('span', { class: 'mini hidden' })) : ' —')
          : p.finishCards.map((has, c) => h('span', { class: `mini${has ? '' : ' used'}`, style: `background:${CC[c].b}` })));
      box.append(h('div', { class: `pcard${i === g.current && !g.gameOver ? ' current' : ''}` },
        h('div', { class: 'name' }, h('span', { style: `color:${PLAYER_COLORS[i]}` }, p.name), h('span', { class: 'kind' }, p.kind === 'bot' ? `L${p.level}` : 'YOU')),
        h('div', { class: 'money' }, h('img', { src: S.coin() }), p.money),
        tickets, pyr, cards));
    });
  }

  function renderOdds() {
    const d = app.decision;
    const box = $('odds');
    box.innerHTML = '';
    if (!d) {
      box.append(app.game.gameOver ? h('span', { class: 'hint' }, 'Race over.') : h('span', { class: 'thinking' }, 'computing'));
      return;
    }
    const bar = (x, color) => h('div', { class: 'bar' }, h('i', { style: `width:${(100 * x).toFixed(1)}%;background:${color}` }), h('span', {}, pct(x)));
    const t = h('table', { class: 'odds' }, h('tr', {}, h('th', {}, 'CAMEL'), h('th', {}, 'LEG 1ST'), h('th', {}, 'LEG 2ND'), h('th', {}, 'RACE WIN'), h('th', {}, 'RACE LAST')));
    const order = [0, 1, 2, 3, 4].sort((a, b) => d.leg.first[b] - d.leg.first[a]);
    for (const c of order) {
      t.append(h('tr', {}, h('td', {}, chip(c), NAMES[c]), h('td', {}, bar(d.leg.first[c], CC[c].b)), h('td', {}, bar(d.leg.second[c], CC[c].d)),
        h('td', {}, bar(d.race.win[c], '#feae34')), h('td', {}, bar(d.race.lose[c], '#8b9bb4'))));
    }
    box.append(t, h('div', { class: 'oddsfoot' },
      `Leg odds: exact (${d.leg.leaves.toLocaleString()} outcomes enumerated). Race odds: ${d.race.sims.toLocaleString()} simulated races. `,
      `Race ends this leg: ${pct(d.leg.endProb)} · expected further legs: ${d.race.expLegs.toFixed(1)}`));
  }

  // ------------------------------------------------------------------ action labels & explanations
  function label(a, g, mask) {
    switch (a.type) {
      case 'ticket': return [chip(a.color), `LEG BET ${NAMES[a.color]} ${g.ticketStacks[a.color][0] ?? ''}`];
      case 'pyramid': return ['ROLL PYRAMID'];
      case 'tile': return [`${a.side > 0 ? 'CHEER' : 'BOO'} TILE @${a.space}`];
      case 'overall': return mask ? [`RACE ${a.pile === 'winner' ? 'WIN' : 'LAST'}: ?`] : [chip(a.color), `RACE ${a.pile === 'winner' ? 'WIN' : 'LAST'}: ${NAMES[a.color]}`];
    }
    return ['?'];
  }
  const labelText = (a, g, mask) => label(a, g, mask).map((x) => (typeof x === 'string' ? x : '')).join('');

  function maskFor(playerIdx) {
    return !app.godView && app.game.players[playerIdx].kind !== 'human';
  }

  function explain(entry, d, g) {
    const a = entry.action;
    const x = entry.detail || {};
    let main = '';
    switch (a.type) {
      case 'ticket': {
        const rest = 1 - x.p1 - x.p2;
        main = `${NAMES[a.color]} leads the leg ${pct(x.p1)}, is 2nd ${pct(x.p2)} → ${x.value}×${x.p1.toFixed(2)} + 1×${x.p2.toFixed(2)} − 1×${rest.toFixed(2)} = ${sgn(entry.ev)} EP`;
        break;
      }
      case 'pyramid':
        main = x.endsLeg
          ? '+1 EP for sure. This is the last die: the leg is scored now and the next player opens the new leg.'
          : '+1 EP for sure. On average the roll does not change what tickets are worth, but it reveals a die to the next players.';
        break;
      case 'tile': {
        const shift = entry.ev - x.coins;
        main = `${x.coins.toFixed(2)} camel landings expected on it this leg (+1 EP each)`;
        if (Math.abs(shift) > 0.02) main += `, and it ${shift > 0 ? 'helps' : 'hurts'} my leg tickets by ${Math.abs(shift).toFixed(2)}`;
        main += ` → ${sgn(entry.ev)} EP`;
        break;
      }
      case 'overall':
        if (maskFor(d.player)) { main = 'A secret bet on the race winner / loser.'; break; }
        main = `${NAMES[a.color]} ${a.pile === 'winner' ? 'wins' : 'finishes last in'} ${pct(x.p)} of simulated races, ${x.ahead} card(s) already on the pile → card worth ${sgn(x.cardEV)}, minus ${x.option.toFixed(2)} for spending the card now (it could be played later with better odds) = ${sgn(entry.ev)} EP`;
        break;
    }
    let sub = '';
    if (d.depth > 1) {
      sub = `Lookahead score ${sgn(entry.score)} (my equity minus the others' average, ${d.depth} plies)`;
      if (entry.reply) sub += `; expected answer from ${g.players[entry.replyPlayer].name}: ${labelText(entry.reply, g, maskFor(entry.replyPlayer))}`;
      sub += '.';
    }
    return { main, sub };
  }

  // ------------------------------------------------------------------ decision panel
  function renderDecision() {
    const g = app.game;
    const box = $('decision');
    box.innerHTML = '';
    if (g.gameOver) {
      box.append(h('h2', {}, 'Race over'), h('button', { class: 'btn big', onclick: showGameOver }, 'Show results'), ' ', h('button', { class: 'btn alt', onclick: undo }, 'Undo'));
      return;
    }
    const pi = g.current;
    const p = g.players[pi];
    const isBot = p.kind === 'bot';
    const d = app.decision;
    box.append(h('h2', {}, isBot ? 'Bot decision' : 'Your move'));
    box.append(h('div', { class: 'who' }, h('b', { style: `color:${PLAYER_COLORS[pi]}` }, p.name), isBot ? ` · ${LEVELS[p.level]}` : ' · choose an action below'));

    const controls = h('div', { class: 'controls' });
    if (isBot) {
      const overriding = app.selected != null && d && app.selected !== 0;
      controls.append(h('button', { class: 'btn go big', disabled: !d || app.animating, onclick: approve, title: 'Enter' }, overriding ? '✔ Play selected' : '✔ Approve'));
    }
    controls.append(
      h('button', { class: `btn ${app.auto ? 'on' : 'alt'}`, onclick: toggleAuto, title: 'Bots play their moves without waiting for your approval (A)' }, app.auto ? '❚❚ Auto bots' : '▶ Auto bots'),
      h('select', { onchange: (e) => { app.delay = Number(e.target.value); } },
        SPEEDS.map(([n, ms]) => h('option', { value: ms, selected: ms === app.delay }, n))),
      h('button', { class: 'btn alt', onclick: undo, disabled: !app.history.length, title: 'U' }, '↶ Undo'),
    );
    box.append(controls);
    if (!isBot && app.auto) box.append(h('div', { class: 'hint', style: 'margin:-2px 0 8px' }, 'Auto is on: after your move the bots play by themselves until it is your turn again.'));

    if (!d) {
      box.append(h('div', { class: 'thinking' }, isBot ? 'thinking' : 'computing hints'));
      if (!isBot) box.append(actionPad());
      return;
    }
    const mask = maskFor(pi);
    if (isBot) {
      const shown = app.selected != null ? d.ranked[app.selected] : d.ranked[0];
      box.append(h('div', { class: 'proposal' }, app.selected != null && app.selected !== 0 ? 'OVERRIDE: ' : 'PROPOSES: ', ...label(shown.action, g, mask)));
      const ex = explain(shown, d, g);
      box.append(h('div', { class: 'why' }, ex.main, ex.sub ? h('span', { class: 'sub' }, ex.sub) : null));
    } else {
      box.append(actionPad());
    }
    if (isBot || app.hints) box.append(rankTable(d, g, isBot, mask));
    const tools = h('div', { class: 'controls', style: 'margin:8px 0 0' });
    if (isBot) tools.append(h('button', { class: 'linkish', onclick: () => { app.showPad = !app.showPad; app.tilePick = null; renderDecision(); renderCells(); } }, app.showPad ? 'hide action pad' : 'override with any action…'));
    tools.append(...[
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: app.godView, onchange: (e) => { app.godView = e.target.checked; renderAll(); } }), 'show hidden cards'),
      !isBot ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: app.hints, onchange: (e) => { app.hints = e.target.checked; renderDecision(); } }), 'engine hints') : null,
      h('span', { class: 'hint' }, `${d.stats.ms} ms · ${d.stats.leaves.toLocaleString()} leg outcomes`),
    ].filter(Boolean));
    box.append(tools);
    if (isBot && app.showPad) box.append(actionPad());
  }

  function rankTable(d, g, isBot, mask) {
    const rows = app.showAll ? d.ranked : d.ranked.slice(0, 10);
    const t = h('table', { class: 'rank' }, h('tr', {}, h('th', {}, '#'), h('th', {}, 'ACTION'), h('th', { title: 'expected EP gained by this action alone' }, 'EV'), h('th', { title: 'gain in (my equity − others average) after lookahead' }, 'SCORE'), h('th', {}, 'EXPECTED ANSWER')));
    rows.forEach((r, i) => {
      const sel = app.selected === i;
      t.append(h('tr', {
        class: `row${i === 0 ? ' best' : ''}${sel ? ' sel' : ''}`,
        title: explain(r, d, g).main,
        onclick: () => {
          if (isBot) { app.selected = i; clearTimeout(app.timer); renderDecision(); }
          else play(r.action);
        },
      },
      h('td', {}, i + 1), h('td', {}, ...label(r.action, g, mask)),
      h('td', { class: `num ${cls(r.ev)}` }, sgn(r.ev)), h('td', { class: `num ${cls(r.score)}` }, d.depth > 1 ? sgn(r.score) : '—'),
      h('td', { class: 'reply' }, r.reply ? `${g.players[r.replyPlayer].name}: ${labelText(r.reply, g, maskFor(r.replyPlayer))}` : (r.action.type === 'pyramid' && d.depth > 1 ? 'depends on the die' : ''))));
    });
    const wrap = h('div', {}, t);
    if (d.ranked.length > 10) wrap.append(h('button', { class: 'linkish', onclick: () => { app.showAll = !app.showAll; renderDecision(); } }, app.showAll ? 'show top 10' : `show all ${d.ranked.length} options`));
    wrap.append(h('div', { class: 'hint' }, isBot ? 'Click a row to make the bot play it instead. Tile spots no camel can reach and worthless tile moves are left out.' : 'Click a row to play it.'));
    return wrap;
  }

  function actionPad() {
    const g = app.game;
    const pl = g.players[g.current];
    const pad = h('div', { class: 'pad' });
    const tickets = h('div', { class: 'btns' });
    for (let c = 0; c < 5; c++) {
      const top = g.ticketStacks[c][0];
      tickets.append(h('button', { class: 'btn chip', style: `background:${CC[c].b};color:${c === 3 ? '#1a1020' : '#fff'}`, disabled: !top, onclick: () => play({ type: 'ticket', color: c }) }, top || '—'));
    }
    pad.append(h('span', { class: 'lbl' }, 'LEG BET'), tickets);
    pad.append(h('span', { class: 'lbl' }, 'PYRAMID'), h('div', { class: 'btns' }, h('button', { class: 'btn chip', onclick: () => play({ type: 'pyramid' }) }, 'roll (+1 EP)')));
    const tileRow = h('div', { class: 'btns' });
    if (app.tilePick == null) tileRow.append(h('span', { class: 'hint' }, pl.tile ? 'click a blinking space to move your tile' : 'click a blinking space on the board'));
    else {
      tileRow.append(`space ${app.tilePick}: `,
        h('button', { class: 'btn chip', style: 'background:#38b764', onclick: () => play({ type: 'tile', space: app.tilePick, side: 1 }) }, 'cheer +1'),
        h('button', { class: 'btn chip', style: 'background:#e43b44;color:#fff', onclick: () => play({ type: 'tile', space: app.tilePick, side: -1 }) }, 'boo −1'),
        h('button', { class: 'linkish', onclick: () => { app.tilePick = null; renderDecision(); renderCells(); } }, 'cancel'));
    }
    pad.append(h('span', { class: 'lbl' }, 'TILE'), tileRow);
    for (const pile of ['winner', 'loser']) {
      const row = h('div', { class: 'btns' });
      for (let c = 0; c < 5; c++) {
        row.append(h('button', { class: 'btn chip', style: `background:${CC[c].b};color:${c === 3 ? '#1a1020' : '#fff'}`, disabled: !pl.finishCards[c], onclick: () => play({ type: 'overall', pile, color: c }) }, NAMES[c].slice(0, 3)));
      }
      pad.append(h('span', { class: 'lbl' }, pile === 'winner' ? 'RACE WIN' : 'RACE LAST'), row);
    }
    pad.append(h('span', {}), h('span', { class: 'hint' }, 'Race bets use your race cards (one per colour, secret to the others): 8/5/3/2/1 EP to the first correct cards, −1 if wrong.'));
    return pad;
  }

  function onCellClick(space) {
    const g = app.game;
    if (g.gameOver || app.animating) return;
    const humanTurn = g.players[g.current].kind === 'human';
    if (!humanTurn && !app.showPad) return;
    if (!R.legalTileSpaces(g, g.current).includes(space)) return;
    clearTimeout(app.timer);
    app.tilePick = space;
    renderDecision();
    renderCells();
  }

  // ------------------------------------------------------------------ log
  function renderLog() {
    const box = $('log');
    box.innerHTML = '';
    for (const item of app.log.slice().reverse()) box.append(item);
  }

  function logAction(before, action, events, entry, meta) {
    const pi = before.current;
    const name = h('b', { style: `color:${PLAYER_COLORS[pi]}` }, before.players[pi].name);
    const mask = maskFor(pi);
    const line = h('div', {}, name, ' ', ...label(action, before, mask));
    const roll = events.find((e) => e.type === 'roll');
    if (roll) {
      line.append(` → ${roll.die === 5 ? `grey die (${roll.shown === 6 ? 'black' : 'white'}) moves ${NAMES[roll.camel]}` : NAMES[roll.camel]} ${roll.value}`);
    }
    for (const e of events) if (e.type === 'tileCoin') line.append(` · ${before.players[e.player].name} +1 (tile @${e.space})`);
    if (entry) line.append(h('span', { class: 'exp' }, ` · EV ${sgn(entry.ev)}`));
    if (meta && meta.override) line.append(h('div', { class: 'ovr' }, `overridden: the bot preferred ${labelText(meta.proposed, before, mask)}`));
    app.log.push(line);
    for (const e of events) {
      if (e.type === 'legEnd') {
        const parts = e.scores.map((s, i) => `${before.players[i].name} ${s.delta >= 0 ? '+' : ''}${s.delta}`).join(', ');
        app.log.push(h('div', { class: 'leg' }, `LEG ${e.leg} SCORED · 1st ${NAMES[e.first]}, 2nd ${NAMES[e.second]} · ${parts}`));
        toast(`LEG ${e.leg} OVER · 1st ${NAMES[e.first]}, 2nd ${NAMES[e.second]} · ${parts}`);
      }
      if (e.type === 'cross') app.log.push(h('div', { class: 'leg' }, `${NAMES[e.camel]} crosses the finish line!`));
      if (e.type === 'gameEnd') {
        app.lastGameEnd = e;
        app.log.push(h('div', { class: 'leg' }, `RACE OVER · winner ${NAMES[e.winner]}, last ${NAMES[e.loser]}`));
      }
    }
  }

  let toastTimer = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.style.display = 'none'; }, 3500);
  }

  // ------------------------------------------------------------------ flow
  function renderAll() {
    renderHeader();
    placeCamels(app.game.pos, app.game.h);
    renderCells();
    renderCenter();
    renderPlayers();
    renderDecision();
    renderOdds();
    renderLog();
  }

  function startTurn() {
    clearTimeout(app.timer);
    app.decision = null;
    app.selected = null;
    app.tilePick = null;
    app.showPad = false;
    app.showAll = false;
    renderAll();
    if (app.game.gameOver) {
      app.auto = false;
      renderDecision();
      showGameOver();
      return;
    }
    const id = ++app.reqId;
    const g = app.game;
    const p = g.players[g.current];
    engine.decide(g, { depth: p.kind === 'bot' ? p.level : 2 }).then((d) => {
      if (id !== app.reqId) return;
      app.decision = d;
      renderDecision();
      renderOdds();
      scheduleAuto();
    }).catch((err) => {
      console.error(err);
      toast('Engine error: ' + err.message);
    });
  }

  function scheduleAuto() {
    clearTimeout(app.timer);
    const g = app.game;
    if (!app.auto || !app.decision || g.gameOver || g.players[g.current].kind !== 'bot') return;
    if (app.selected != null || app.showPad) return; // the user is inspecting / overriding
    app.timer = setTimeout(approve, app.delay);
  }

  function approve() {
    const d = app.decision;
    if (!d || app.animating) return;
    const idx = app.selected ?? 0;
    play(d.ranked[idx].action, idx !== 0 ? { override: true, proposed: d.ranked[0].action } : null);
  }

  function toggleAuto() {
    app.auto = !app.auto;
    renderDecision();
    if (app.auto) scheduleAuto(); else clearTimeout(app.timer);
  }

  async function play(action, meta) {
    const g = app.game;
    if (app.animating || g.gameOver) return;
    if (!R.isLegal(g, action)) { toast('That action is not legal right now.'); return; }
    clearTimeout(app.timer);
    app.reqId++;
    const d = app.decision;
    const entry = d ? d.ranked.find((r) => R.sameAction(r.action, action)) : null;
    if (!meta && d && g.players[g.current].kind === 'bot' && !R.sameAction(action, d.action)) meta = { override: true, proposed: d.action };
    const before = R.cloneState(g);
    app.history.push({ state: before, logLen: app.log.length, lastGameEnd: app.lastGameEnd });
    const events = R.applyAction(g, action);
    logAction(before, action, events, entry, meta);
    await animate(before, events);
    startTurn();
  }

  async function animate(before, events) {
    const roll = events.find((e) => e.type === 'roll');
    if (!roll) return;
    app.animating = true;
    renderDecision();
    const frame = app.delay === 0 ? 60 : Math.min(240, Math.max(110, app.delay / 6));
    const pyr = $('pyr');
    if (pyr) { pyr.classList.add('shake'); await sleep(frame * 2); pyr.classList.remove('shake'); }
    // die pops into its tent
    const tents = document.querySelectorAll('.tent');
    const slot = tents[before.revealed.length];
    if (slot) {
      slot.innerHTML = '';
      slot.append(h('img', { class: 'pop', src: S.die(roll.die, roll.value, roll.shown) }));
    }
    await sleep(frame);
    const zero = new Array(18).fill(0);
    for (let k = 1; k <= roll.value; k++) {
      const P = before.pos.slice(), H = before.h.slice();
      R.moveUnit(P, H, zero, roll.camel, k);
      placeCamels(P, H);
      await sleep(frame);
    }
    placeCamels(app.game.pos, app.game.h);
    await sleep(frame);
    app.animating = false;
  }

  function undo() {
    const last = app.history.pop();
    if (!last) return;
    app.auto = false;
    app.game = last.state;
    app.log.length = last.logLen;
    app.lastGameEnd = last.lastGameEnd;
    closeModal();
    startTurn();
  }

  // ------------------------------------------------------------------ modals
  function closeModal() { $('modal').innerHTML = ''; }

  function showSetup() {
    app.auto = false;
    clearTimeout(app.timer);
    const cfg = JSON.parse(JSON.stringify(app.config || DEFAULT_CONFIG));
    const m = $('modal');
    const draw = () => {
      m.innerHTML = '';
      const seats = h('div', {});
      cfg.seats.forEach((s, i) => {
        seats.append(h('div', { class: 'seat' },
          h('b', { style: `color:${PLAYER_COLORS[i]}` }, i + 1),
          h('input', { type: 'text', value: s.name, maxlength: 12, oninput: (e) => { s.name = e.target.value; } }),
          h('select', { onchange: (e) => { s.kind = e.target.value; draw(); } }, h('option', { value: 'bot', selected: s.kind === 'bot' }, 'bot'), h('option', { value: 'human', selected: s.kind === 'human' }, 'human')),
          s.kind === 'bot'
            ? h('select', { onchange: (e) => { s.level = Number(e.target.value); } }, [1, 2, 3].map((l) => h('option', { value: l, selected: s.level === l }, LEVELS[l])))
            : h('span', { class: 'hint' }, 'you play this seat')));
      });
      m.append(h('div', { class: 'modal' }, h('div', { class: 'box' },
        h('h1', {}, pixText('NEW RACE', 4, '#feae34', '#1a1020')),
        h('p', {}, 'Seats play in this order. Bots show every option they considered; approve their move, override it, or let them run on auto. L1 picks the best immediate expected value, L2 also predicts the next player\'s answer, L3 looks one more move ahead.'),
        h('p', {}, 'Starting grid (2024 rules): each racing die is rolled once and its camel starts on space 1, 2 or 3; the grey die places the two crazy camels on spaces 14–16, facing the wrong way.'),
        seats,
        h('div', { class: 'controls' },
          h('button', { class: 'btn alt chip', disabled: cfg.seats.length >= 5, onclick: () => { cfg.seats.push({ name: `Player ${cfg.seats.length + 1}`, kind: 'bot', level: 2 }); draw(); } }, '+ seat'),
          h('button', { class: 'btn alt chip', disabled: cfg.seats.length <= 2, onclick: () => { cfg.seats.pop(); draw(); } }, '− seat')),
        h('div', { class: 'foot' },
          h('span', { class: 'hint' }, 'seed (0 = random)'),
          h('input', { type: 'number', value: cfg.seed, style: 'width:110px', oninput: (e) => { cfg.seed = Number(e.target.value) || 0; } }),
          app.game ? h('button', { class: 'btn alt', onclick: closeModal }, 'Cancel') : null,
          h('button', { class: 'btn go big', onclick: () => { app.config = cfg; closeModal(); newGame(cfg); } }, 'Start')))));
    };
    draw();
  }

  function showGameOver() {
    const g = app.game;
    if (!g.gameOver) return;
    const e = app.lastGameEnd;
    const m = $('modal');
    const standings = g.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.money - a.p.money);
    const body = h('div', { class: 'box' }, h('h1', {}, pixText('RACE OVER', 4, '#feae34', '#1a1020')));
    body.append(h('h2', {}, 'Final order'));
    const order = h('div', { class: 'finalrow' });
    g.result.ranking.forEach((c, k) => order.append(h('div', { style: 'text-align:center' }, h('img', { src: S.camel(c, false) }), h('div', { class: 'hint' }, `${k + 1}.`))));
    body.append(order);
    if (e) {
      for (const pile of ['winner', 'loser']) {
        body.append(h('h2', { style: 'margin-top:10px' }, pile === 'winner' ? `Race winner bets (${NAMES[e.winner]})` : `Race loser bets (${NAMES[e.loser]})`));
        if (!e.detail[pile].length) body.append(h('div', { class: 'hint' }, 'no cards'));
        e.detail[pile].forEach((x, k) => body.append(h('div', {}, `${k + 1}. `, h('b', { style: `color:${PLAYER_COLORS[x.player]}` }, g.players[x.player].name), ' ', chip(x.color), NAMES[x.color], ' ', h('span', { class: cls(x.amount) }, `${x.amount > 0 ? '+' : ''}${x.amount}`))));
      }
    }
    body.append(h('h2', { style: 'margin-top:10px' }, 'Money'));
    standings.forEach(({ p, i }, k) => body.append(h('div', { class: 'finalrow' }, h('b', { style: `color:${PLAYER_COLORS[i]};width:120px` }, `${k + 1}. ${p.name}`), h('img', { src: S.coin(), style: 'width:21px;height:21px' }), h('b', {}, p.money), g.result.winners.includes(i) ? h('span', { class: 'pos' }, ' ★ WINNER') : '')));
    body.append(h('div', { class: 'foot' }, h('button', { class: 'btn alt', onclick: closeModal }, 'Close'), h('button', { class: 'btn alt', onclick: undo }, 'Undo last move'), h('button', { class: 'btn go big', onclick: showSetup }, 'New race')));
    m.innerHTML = '';
    m.append(h('div', { class: 'modal' }, body));
  }

  function newGame(cfg) {
    const seed = cfg.seed || ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    app.game = R.newGame({ players: cfg.seats.map((s, i) => ({ name: s.name || `Player ${i + 1}`, kind: s.kind, level: s.level })), seed });
    app.history = [];
    app.log = [h('div', { class: 'leg' }, `New race · seed ${seed}`)];
    app.lastGameEnd = null;
    app.godView = !cfg.seats.some((s) => s.kind === 'human');
    startTurn();
  }

  // ------------------------------------------------------------------ boot
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || $('modal').innerHTML) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (app.game.players[app.game.current].kind === 'bot') approve(); }
    else if (e.key === 'a' || e.key === 'A') toggleAuto();
    else if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') undo();
    else if (e.key === 'Escape') { app.selected = null; app.tilePick = null; renderDecision(); renderCells(); }
  });

  $('logo').append(pixText('DUNE DERBY', 5, '#feae34', '#743f39'));
  $('btnNew').addEventListener('click', showSetup);
  buildBoard();
  if (params.has('seed')) {
    app.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    app.config.seed = Number(params.get('seed'));
    newGame(app.config);
  } else {
    app.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    newGame(app.config);
    showSetup();
  }
})();
