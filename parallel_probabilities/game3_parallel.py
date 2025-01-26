import time
initime = time.time()

import sys
sys.path.append('../')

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