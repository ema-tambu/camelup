import time
initime = time.time()

from board import Board
from probabilities import Probabilities, Exacts

# set the seed for reproducibility
import numpy as np
seed = 2
np.random.seed(seed=seed)

# Initialize empty boardgame
boardgame = Board()
prob_counter = Exacts(boardgame.export_board_status())

# Winning probabilities for the first round
prob_counter.exact_prob_next_round()
prob_counter.print_probabilities()

# First round
boardgame.move_camel('violet', 1)
# boardgame.move_camel('green', 2)
boardgame.move_camel('white', 3)
boardgame.move_camel('yellow', 2)
boardgame.move_camel('red', 3)
boardgame.move_camel('blue', 3)

boardgame.update_winners()
boardgame.print_board()

print(f'winners first round: {boardgame.get_turn_winners()}')


# Winning probabilities for the second round
prob_counter.update_board_status(boardgame.export_board_status())
# prob_counter.exact_prob_next_round()
# prob_counter.print_probabilities()


# TODO: simulate all possible second round outcomes and
# compute probabilities for the third round

# Second round
prob_counter.random_round(boardgame=boardgame)
boardgame.update_winners()
boardgame.print_board()
print(f'winners second round: {boardgame.get_turn_winners()}')


# third round
prob_counter.update_board_status(boardgame.export_board_status())
prob_counter.exact_prob_next_round()
prob_counter.print_probabilities()

prob_counter.random_round(boardgame=boardgame)
boardgame.update_winners()
boardgame.print_board()
print(f'winners third round: {boardgame.get_turn_winners()}')


print(f'elapsed time: {time.time()-initime:.2f} seconds')