from board import Board
from probs_unit import ProbsUnit
import numpy as np
import itertools

import concurrent.futures

class ProbsHead():
    def __init__(self, initial_board_status):
        self.initial_board_status = initial_board_status
        self.board = Board()
        self.board.import_board_status(initial_board_status)

        self.colors = self.board.colors
        self.probabilities_first = {color: 0 for color in self.colors}
        self.probabilities_second = {color: 0 for color in self.colors}

        self.combinations = None
        self.permutations = None

        self.worker = ProbsUnit(initial_board_status)

    def update_board_status(self, board_status):
        self.initial_board_status = board_status
        self.board.import_board_status(board_status)

    def exact_probabilities_next_round(self):
        if self.board.turn_is_over():
            self._compute_probabilities()
        else:
            print("not implemented yet")
    
    def _compute_combinations_and_permutations(self):
        """
        Compute all possible permutations of 5 dice
        'blue', 'green', 'red', 'yellow', 'violet', 'grey'
        and compute all possible combinations of 5 dice values
        """
        
        # permutations of 6 objects (dice) in 5 positions
        objects = np.array([0, 1, 2, 3, 4, 5])
        slots = len(objects) - 1
        permutations = [c for c in itertools.permutations(objects, slots)]
        permutations = np.array(permutations)

        # all possible combinations of 5 dice values
        combinations = np.array(list(itertools.product([1, 2, 3, 4, 5, 6], repeat=5)))

        self.combinations = combinations
        self.permutations = permutations
        self.worker.combinations = combinations
    
    def print_probabilities(self):
        print('\n\nProbabilities of being first:')
        for color in self.colors:
            print(f'{color}: {self.probabilities_first[color]*100:.2f}%')
        print()
        print('\nProbabilities of being second:')
        for color in self.colors:
            print(f'{color}: {self.probabilities_second[color]*100:.2f}%')
        print()
    
    def _compute_probabilities(self):
        """
        Compute the probabilities of being first or second
        in parallel
        """
        self._compute_combinations_and_permutations()

        # TODO: partire da esempio parallel2.py per aggiustare questa funzione

        # penso che self.permutation debba avere almeno due dimensioni e trasposto.
        # se è un numpy array viene diviso per righe nei vari workers

        with concurrent.futures.ProcessPoolExecutor() as executor:
            results = list(executor.map(self.worker.compute_probabilities, self.permutations))
        
        # ok now results should be a list of tuples of 
        # dictionaries, let's sum all the probabilities 
        for result in results:
            for color in self.colors:
                self.probabilities_first[color] += result[0][color]
                self.probabilities_second[color] += result[1][color]

        # normalize the probabilities
        length1 = sum(self.probabilities_first.values())
        length2 = sum(self.probabilities_second.values())
        for color in self.colors:
            self.probabilities_first[color] /= length1
            self.probabilities_second[color] /= length2
        