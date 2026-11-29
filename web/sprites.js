/*
 * DUNE DERBY - pixel art.
 * Every sprite is a tiny grid of characters (or a few drawing calls) rendered once to a
 * canvas and cached as a data URL. Displayed with `image-rendering: pixelated`.
 */
(function (root) {
  'use strict';

  const OUTLINE = '#1a1020';
  const CAMEL_COLORS = [
    { b: '#3b5dc9', d: '#29366f', l: '#41a6f6', name: 'blue' },
    { b: '#38b764', d: '#257179', l: '#a7f070', name: 'green' },
    { b: '#e43b44', d: '#a22633', l: '#f77b6b', name: 'red' },
    { b: '#fee761', d: '#d9a020', l: '#fffbd0', name: 'yellow' },
    { b: '#9b5de5', d: '#5a2e8a', l: '#c9a0f0', name: 'purple' },
    { b: '#f4f4f4', d: '#94b0c2', l: '#ffffff', name: 'white' },
    { b: '#3a4466', d: '#262b44', l: '#5a6988', name: 'black' },
  ];

  const CAMEL = [
    '............kkk.',
    '...........kbbbk',
    '...........kbkbk',
    '...........kbbbk',
    '...kllbk...kbbk.',
    '..klbbbbk.kbbk..',
    '.kbcocobbbbbbk..',
    'kbbcocobbbbbbk..',
    'kdbbbbbbbbbbdk..',
    '.kddddddddddk...',
    '..kdk..kdk.kdk..',
    '..kdk..kdk.kdk..',
    '..kk...kk..kk...',
  ];

  // 3x5 pixel font, one string per row
  const FONT = {
    "A": [".#.", "#.#", "###", "#.#", "#.#"], "B": ["##.", "#.#", "##.", "#.#", "##."], "C": [".##", "#..", "#..", "#..", ".##"],
    "D": ["##.", "#.#", "#.#", "#.#", "##."], "E": ["###", "#..", "##.", "#..", "###"], "F": ["###", "#..", "##.", "#..", "#.."],
    "G": [".##", "#..", "#.#", "#.#", ".##"], "H": ["#.#", "#.#", "###", "#.#", "#.#"], "I": ["###", ".#.", ".#.", ".#.", "###"],
    "J": ["..#", "..#", "..#", "#.#", ".#."], "K": ["#.#", "#.#", "##.", "#.#", "#.#"], "L": ["#..", "#..", "#..", "#..", "###"],
    "M": ["#.#", "###", "###", "#.#", "#.#"], "N": ["##.", "#.#", "#.#", "#.#", "#.#"], "O": [".#.", "#.#", "#.#", "#.#", ".#."],
    "P": ["##.", "#.#", "##.", "#..", "#.."], "Q": [".#.", "#.#", "#.#", "##.", ".##"], "R": ["##.", "#.#", "##.", "#.#", "#.#"],
    "S": [".##", "#..", ".#.", "..#", "##."], "T": ["###", ".#.", ".#.", ".#.", ".#."], "U": ["#.#", "#.#", "#.#", "#.#", "###"],
    "V": ["#.#", "#.#", "#.#", "#.#", ".#."], "W": ["#.#", "#.#", "###", "###", "#.#"], "X": ["#.#", "#.#", ".#.", "#.#", "#.#"],
    "Y": ["#.#", "#.#", ".#.", ".#.", ".#."], "Z": ["###", "..#", ".#.", "#..", "###"], "0": ["###", "#.#", "#.#", "#.#", "###"],
    "1": [".#.", "##.", ".#.", ".#.", "###"], "2": ["##.", "..#", ".#.", "#..", "###"], "3": ["##.", "..#", ".#.", "..#", "##."],
    "4": ["#.#", "#.#", "###", "..#", "..#"], "5": ["###", "#..", "##.", "..#", "##."], "6": [".##", "#..", "###", "#.#", "###"],
    "7": ["###", "..#", ".#.", ".#.", ".#."], "8": ["###", "#.#", "###", "#.#", "###"], "9": ["###", "#.#", "###", "..#", "##."],
    "+": ["...", ".#.", "###", ".#.", "..."], "-": ["...", "...", "###", "...", "..."], " ": ["...", "...", "...", "...", "..."],
    "!": [".#.", ".#.", ".#.", "...", ".#."], "?": ["##.", "..#", ".#.", "...", ".#."], ".": ["...", "...", "...", "...", ".#."],
    ":": ["...", ".#.", "...", ".#.", "..."], "'": [".#.", ".#.", "...", "...", "..."], "%": ["#.#", "..#", ".#.", "#..", "#.#"],
  };
  function glyph(ch) { return FONT[ch] || FONT['?']; }

  const cache = new Map();
  function cached(key, fn) {
    if (!cache.has(key)) cache.set(key, fn());
    return cache.get(key);
  }

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return [c, g];
  }

  function drawGrid(g, rows, palette, ox = 0, oy = 0, flip = false) {
    const w = rows[0].length;
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        const col = palette[ch];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(ox + (flip ? w - 1 - x : x), oy + y, 1, 1);
      }
    });
  }

  /** Camel sprite (16x13). flip: face left. */
  function camel(c, flip) {
    return cached(`camel${c}${flip ? 'f' : ''}`, () => {
      const pal = CAMEL_COLORS[c];
      const [cv, g] = canvas(16, 13);
      const crazy = c >= 5;
      drawGrid(g, CAMEL, {
        k: OUTLINE, b: pal.b, d: pal.d, l: pal.l,
        c: crazy ? '#e43b44' : '#f4e4c1', o: crazy ? '#1a1020' : '#f77622',
      }, 0, 0, flip);
      return cv.toDataURL();
    });
  }

  /** Text in the 3x5 font. Returns {url, w, h} in source pixels. */
  function text(str, color = '#ffeecc', shadow = null) {
    str = String(str).toUpperCase();
    return cached(`t${str}${color}${shadow}`, () => {
      const w = str.length * 4 - 1 + (shadow ? 1 : 0);
      const h = 5 + (shadow ? 1 : 0);
      const [cv, g] = canvas(Math.max(1, w), h);
      const paint = (col, dx, dy) => {
        g.fillStyle = col;
        [...str].forEach((ch, i) => {
          glyph(ch).forEach((row, y) => {
            for (let x = 0; x < 3; x++) if (row[x] === '#') g.fillRect(i * 4 + x + dx, y + dy, 1, 1);
          });
        });
      };
      if (shadow) paint(shadow, 1, 1);
      paint(color, 0, 0);
      return { url: cv.toDataURL(), w, h };
    });
  }

  /** Die face (11x11): racing dice in their colour, grey die with white/black pips. */
  function die(dieIdx, value, shown) {
    return cached(`die${dieIdx}_${value}_${shown}`, () => {
      const [cv, g] = canvas(11, 11);
      const body = dieIdx === 5 ? '#8b9bb4' : CAMEL_COLORS[dieIdx].b;
      const dark = dieIdx === 5 ? '#566c86' : CAMEL_COLORS[dieIdx].d;
      let pip = dieIdx === 5 ? (shown === 6 ? '#1a1020' : '#ffffff') : (dieIdx === 3 || dieIdx === 5 ? '#1a1020' : '#ffffff');
      g.fillStyle = OUTLINE; g.fillRect(1, 0, 9, 11); g.fillRect(0, 1, 11, 9);
      g.fillStyle = body; g.fillRect(1, 1, 9, 9);
      g.fillStyle = dark; g.fillRect(1, 9, 9, 1); g.fillRect(9, 1, 1, 9);
      g.fillStyle = pip;
      const P = { 1: [[4, 4]], 2: [[2, 2], [6, 6]], 3: [[2, 2], [4, 4], [6, 6]] }[value] || [];
      for (const [x, y] of P) g.fillRect(x, y, 2, 2);
      return cv.toDataURL();
    });
  }

  /** The dice pyramid (32x22). */
  function pyramid() {
    return cached('pyramid', () => {
      const [cv, g] = canvas(32, 22);
      for (let y = 0; y < 16; y++) {
        const half = y + 1;
        const x0 = 16 - half, x1 = 16 + half;
        g.fillStyle = OUTLINE; g.fillRect(x0 - 1, y + 2, x1 - x0 + 2, 1);
        g.fillStyle = '#ffcd75'; g.fillRect(x0, y + 2, 16 - x0, 1);
        g.fillStyle = '#d9a066'; g.fillRect(16, y + 2, x1 - 16, 1);
        if (y % 3 === 2) { g.fillStyle = '#b86f50'; g.fillRect(x0 + 1, y + 2, x1 - x0 - 2, 1); }
      }
      g.fillStyle = OUTLINE; g.fillRect(0, 18, 32, 1);
      g.fillStyle = '#743f39'; g.fillRect(14, 13, 4, 5);
      g.fillStyle = OUTLINE; g.fillRect(15, 0, 2, 2);
      return cv.toDataURL();
    });
  }

  /** Spectator tile (12x12): cheer (green, +1) or boo (red, -1), owner initial. */
  function tile(side, ownerColor) {
    return cached(`tile${side}${ownerColor}`, () => {
      const [cv, g] = canvas(12, 12);
      g.fillStyle = OUTLINE; g.fillRect(0, 0, 12, 12);
      g.fillStyle = side > 0 ? '#38b764' : '#e43b44'; g.fillRect(1, 1, 10, 10);
      g.fillStyle = ownerColor || '#ffeecc'; g.fillRect(1, 1, 10, 2);
      const t = side > 0 ? '+1' : '-1';
      [...t].forEach((ch, i) => glyph(ch).forEach((row, y) => {
        for (let x = 0; x < 3; x++) if (row[x] === '#') { g.fillStyle = '#ffffff'; g.fillRect(2 + i * 4 + x, 5 + y, 1, 1); }
      }));
      return cv.toDataURL();
    });
  }

  /** Coin (7x7). */
  function coin() {
    return cached('coin', () => {
      const [cv, g] = canvas(7, 7);
      drawGrid(g, ['.kkkkk.', 'kyyyyok', 'kyooyok', 'kyooyok', 'kyyyyok', 'koooook', '.kkkkk.'],
        { k: OUTLINE, y: '#feae34', o: '#d9a020' });
      return cv.toDataURL();
    });
  }

  /** Pyramid ticket (7x7 hexagon-ish). */
  function pyramidTicket(used) {
    return cached(`pt${used}`, () => {
      const [cv, g] = canvas(7, 7);
      drawGrid(g, ['.kkkkk.', 'kyyyyyk', 'kyykyyk', 'kykkkyk', 'kyyyyyk', 'kyyyyyk', '.kkkkk.'],
        { k: OUTLINE, y: used ? '#5d4a52' : '#f4e4c1' });
      return cv.toDataURL();
    });
  }

  /** Background dune strip for the board centre (repeatable 16x8). */
  function sandTexture(base, speck) {
    return cached(`sand${base}${speck}`, () => {
      const [cv, g] = canvas(16, 16);
      g.fillStyle = base; g.fillRect(0, 0, 16, 16);
      g.fillStyle = speck;
      for (const [x, y] of [[2, 3], [9, 1], [13, 6], [5, 10], [11, 13], [1, 14], [7, 7], [14, 11]]) g.fillRect(x, y, 1, 1);
      return cv.toDataURL();
    });
  }

  /** Checkered finish line (8x2 repeat). */
  function checker() {
    return cached('checker', () => {
      const [cv, g] = canvas(4, 4);
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 4, 4);
      g.fillStyle = OUTLINE; g.fillRect(0, 0, 2, 2); g.fillRect(2, 2, 2, 2);
      return cv.toDataURL();
    });
  }

  const Sprites = { CAMEL_COLORS, OUTLINE, camel, text, die, pyramid, tile, coin, pyramidTicket, sandTexture, checker };
  (root.DD = root.DD || {}).Sprites = Sprites;
})(typeof globalThis !== 'undefined' ? globalThis : this);
