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
    
    def print_probabilities(self):
        print('\n\nProbabilities of being first:')
        for color in self.colors:
            print(f'{color}: {self.probabilities_first[color]*100:.2f}%')
        print()
        print('\nProbabilities of being second:')
        for color in self.colors:
            print(f'{color}: {self.probabilities_second[color]*100:.2f}%')
        print()
    
    def _adjust_comb_perm(self, comb, perm):
        """
        Check if the grey dice (n5) is present in the permutation and if the value of the grey dice
        is greater than 3. If so, then the grey dice is replaced with a 6 (becomes black), 
        otherwise it remains a 5 (remains white).
        After that, the combination is remapped from 1-6 to 1-3.
        """
        # copy: `perm` is a row view of self.permutations, modifying it in place
        # would permanently turn the grey die black for every later combination
        perm = np.array(perm, copy=True)
        if 5 in perm:
            grey_dice = np.argmax(perm == 5)
            if comb[grey_dice] > 3:
                perm[grey_dice] = 6
        
        # remap comb 1->6 to 1->3
        comb = np.mod(comb - 1, 3) + 1
        return comb, perm

    def random_round(self, boardgame = None):

        if boardgame is None:
            boardgame = self.board

        assert boardgame.turn_is_over(), 'Turn is not over'
        boardgame.reset_turn()

        # check if the combinations and permutations have been computed, 
        # otherwise compute them
        if self.combinations is None or self.permutations is None:
            self._compute_combinations_and_permutations()
        
        # sample a random combination from the list of combinations
        # and apply a random permutation to it from the list of permutations
        comb = self.combinations[np.random.randint(0, self.combinations.shape[0])]
        perm = self.permutations[np.random.randint(0, len(self.permutations))]

        # adjust the combination and permutation
        comb, perm = self._adjust_comb_perm(comb, perm)

        for i in range(len(comb)):
            boardgame.move_camel(self.colors[list(perm)[i]], comb[i])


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

        # adjust the combination and permutation
        comb, perm = self._adjust_comb_perm(comb, perm)

        self.board.reset_turn()
        
        # TODO: this now should be superfluous, we don't have the dice with zero value
        safety_counter = 0
        for i in range(len(comb)):
            if comb[i]:
                self.board.move_camel(self.colors[list(perm)[i]], comb[i])
                safety_counter += 1
        assert safety_counter == 5, 'wrong number of dice have been used'
        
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

        progress = 0
        iter = 0
        # DONE: parallelize this loop
        tot_length = len(self.combinations)*len(self.permutations)
        for perm in self.permutations:
            for comb in self.combinations:
                
                # if progress % 10000 == 0:
                if iter/tot_length*100 > progress:
                    print(f'progress: {progress}%')
                    progress += 1   # print every xx% of the total iterations
                iter += 1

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