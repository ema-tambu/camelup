"""
Generate random move sequences with the original Python Board (legacy/board.py) and dump
the resulting stacks as JSON, so tests/rules.test.js can check that the JS port moves
camels exactly like the Python code did.

Only moves the Python Board supports are generated: no spectator tiles, no crossing the
finish line, crazy camels never moving below space 1.
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'legacy'))
from board import Board  # noqa: E402

COLORS = ['blue', 'green', 'red', 'yellow', 'violet', 'white', 'black']


def run(seed, n_moves):
    rnd = random.Random(seed)
    board = Board()
    moves = []
    for _ in range(n_moves):
        if len(board.rolled_dice) >= 5:
            board.reset_turn()
        options = []
        for color in COLORS:
            if color in board.rolled_dice:
                continue
            camel = board.color_to_object(color)
            for steps in (1, 2, 3):
                if color in board.counter_colors:
                    ok = camel.position - steps > 0
                else:
                    ok = camel.position + steps <= board.total_cells
                if ok:
                    options.append((color, steps))
        if not options:
            break
        color, steps = rnd.choice(options)
        board.move_camel(color, steps)
        moves.append([COLORS.index(color), steps])
    cells = {str(c.number): [COLORS.index(x) for x in c.camels] for c in board.cells if c.camels}
    return {'seed': seed, 'moves': moves, 'cells': cells}


if __name__ == '__main__':
    out = [run(seed, 12) for seed in range(200)]
    json.dump(out, sys.stdout)
