from board import Board
from probabilities import Probabilities, Exacts

# set the seed for reproducibility
import numpy as np
seed = 2
np.random.seed(seed=seed)

# Initialize empty boardgame
boardgame = Board()
prob_counter = Exacts(boardgame.export_board_status())

# simulate some random rounds

for _ in range(5):
    prob_counter.random_round(boardgame=boardgame)
    boardgame.update_winners()
    boardgame.print_board()
    print(f'round winners: {boardgame.get_turn_winners()}')
    prob_counter.update_board_status(boardgame.export_board_status())