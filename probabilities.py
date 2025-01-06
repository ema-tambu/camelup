from board import Board
import numpy as np
import itertools

# here we can implement all the tools from computational statistics
# and give an estimate of the probabilities of winning the game

class Probabilities():
    def __init__(self, initial_board_status):
        self.initial_board_status = initial_board_status
        self.board = Board()
        self.board.import_board_status(initial_board_status)
        
        self.colors = self.board.colors
        self.probabilities_first = {color: 0 for color in self.colors}
        self.probabilities_second = {color: 0 for color in self.colors}
        
        self.combinations = None
        self.permutations = None
    
    def update_board_status(self, board_status):
        self.initial_board_status = board_status
        self.board.import_board_status(board_status)
    
    def _compute_combinations_and_permutations(self):
        #TODO: this will have to be flexible for a different number of dice
        # use recursive calls?
        combinations = []
        for blu in range(1,4):
            for gre in range(1,4):
                for red in range(1,4):
                    for yel in range(1,4):
                        for vio in range(1,4):
                            combinations.append(np.array([blu, gre, red, yel, vio]))
        combinations = np.array(combinations)
        permutations = list(itertools.permutations(range(combinations.shape[1])))
        self.combinations = combinations
        self.permutations = permutations
    
    def print_probabilities(self):
        print('\n\nProbabilities of being first:')
        for color in self.colors:
            print(f'{color}: {self.probabilities_first[color]*100:.2f}%')
        print()
        print('\nProbabilities of being second:')
        for color in self.colors:
            print(f'{color}: {self.probabilities_second[color]*100:.2f}%')
        print()
    
    def random_round(self, boardgame = None):

        if boardgame is None:
            boardgame = self.board

        assert boardgame.turn_is_over(), 'Turn is not over'
        boardgame.reset_turn()

        shuffled_colors = np.random.permutation(self.colors)
        for camel in shuffled_colors:
            boardgame.move_camel(camel, np.random.randint(1, 4))


class Exacts(Probabilities):
    def __init__(self, initial_board_status):
        super().__init__(initial_board_status)
    
    def exact_prob_next_round(self):
        if self.board.turn_is_over():
            self._compute_probabilities_begin_turn()
        else:
            print("not implemented yet")
    
    def _move_and_get_first_second(self, comb, perm):
        assert self.board.turn_is_over(), 'Turn is not over'
        assert len(comb) == 5, 'Combination must have 5 elements'
        assert len(perm) == 5, 'Permutation must have 5 elements'

        self.board.reset_turn()
        
        for i in range(len(comb)):
            self.board.move_camel(self.colors[list(perm)[i]], comb[i])
        
        self.board.update_winners()
        return self.board.get_turn_winners()

    def _compute_probabilities_begin_turn(self):
        assert self.board.turn_is_over(), 'Turn is not over'

        # reset the counter of probabilities
        self.probabilities_first = {color: 0 for color in self.colors}
        self.probabilities_second = {color: 0 for color in self.colors}

        # compute combinations and permutations
        if self.combinations is None or self.permutations is None:
            self._compute_combinations_and_permutations()

        for perm in self.permutations:
            for comb in self.combinations:

                first, second = self._move_and_get_first_second(comb, perm)
                
                self.probabilities_first[first] += 1
                self.probabilities_second[second] += 1
                # reset the board to the initial status
                self.board.import_board_status(self.initial_board_status)
        
        # perform normalization of the probabilities
        total = sum(self.probabilities_first.values())
        for color in self.colors:
            self.probabilities_first[color] /= total
            self.probabilities_second[color] /= total

    
        