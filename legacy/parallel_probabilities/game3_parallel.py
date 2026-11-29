import time
initial_time = time.time()

import sys
# sys.path.append('../')
sys.path.append('/home/tambu-pc/Documents/camelup/')

from board import Board
from probs_head import ProbsHead

# set the seed for reproducibility
import numpy as np
seed = 2
np.random.seed(seed=seed)

# Initialize empty boardgame
boardgame = Board()
prob_counter = ProbsHead(boardgame.export_board_status())

prob_counter.exact_probabilities_next_round()
prob_counter.print_probabilities()

print(f"Total time: {time.time() - initial_time:.2f}s ({(time.time() - initial_time)/60:.2f}min)")