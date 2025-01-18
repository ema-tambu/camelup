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
        Compute all possible combinations of dice values with 6 dice 
        and considering that only 5 dice are rolled. If the grey dice is rolled
        (last position in the list) then it is split into two dice, one white and
        one black. The white dice in 6th position, the black dice in 7th position.
        self.colors = ['blue', 'green', 'red', 'yellow', 'violet', 'white', 'black']
        self.counter_colors = ['white', 'black']
        """
        
        # permutations of 6 objects (dice) in 5 positions
        objects = np.array([0, 1, 2, 3, 4, 5])
        slots = len(objects) - 1
        permutations = [c for c in itertools.permutations(objects, slots)]
        permutations = np.array(permutations)

        # all possible combinations of 5 dice values
        combinations = np.array(list(itertools.product([1, 2, 3, 4, 5, 6], repeat=5)))

        # combinations = []
        # n_dice = 6
        # slots = 5
        # dice_range = 6 # cubic dice (ok)
        # dice_number_range = 3 # possible moves = 1, 2, 3
        
        # # first generate all possible combinations of dice values (from 0 to dice_range)
        # # with "n_dice" dice, even if multiple dice are equal to 0
        # for combination in itertools.product(range(dice_range + 1), repeat=n_dice):
            
        #     # count how many dice are active (not equal to 0). If the number of rolled
        #     #  dice (>0) is equal to "slots" => keep the combination
            
        #     # if sum(1 for value in combination if value != 0) == slots:  # computationally more efficient?
        #     if sum(bool(value) for value in combination) == slots:
        #         # remap 1-6 -> 1-3, 0 -> 0 for all the dice but the last
        #         adjusted_combination = [(value - 1) % dice_number_range + 1 if value != 0 else 0 for value in combination[:slots]]
                
        #         # split the last dice into white and black
        #         # for the first three numbers white moves, for the last three white moves
        #         if combination[-1] <= 3:
        #             adjusted_combination.append(combination[-1])
        #             adjusted_combination.append(0)
        #         else:
        #             adjusted_combination.append(0)
        #             adjusted_combination.append(combination[-1]%3 + 1)
                
        #         # save the combination
        #         combinations.append(adjusted_combination)

        # combinations = np.unique(np.array(combinations), axis=0)
        # permutations = list(itertools.permutations(range(combinations.shape[1])))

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
        Check if the grey dice is present in the permutation and if the value of the grey dice
        is greater than 3. If so, then the grey dice is replaced with a 6 (becomes black), 
        otherwise it remains a 5 (remains white).
        After that, the combination is remapped from 1-6 to 1-3.
        """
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
        # TODO: parallelize this loop
        tot_length = len(self.combinations)*len(self.permutations)
        for perm in self.permutations:
            for comb in self.combinations:
                
                # if progress % 10000 == 0:
                if iter/tot_length*100 > progress:
                    print(f'progress: {progress}%')
                    progress += 10   # print every xx% of the total iterations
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