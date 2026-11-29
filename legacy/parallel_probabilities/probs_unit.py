from board import Board
import numpy as np

class ProbsUnit():
    def __init__(self, board_status, combs = None):
        self.board = Board()
        self.board.import_board_status(board_status)
        self.initial_board_status = board_status
        
        self.colors = self.board.colors
        self.combinations = combs

    def compute_probabilities(self, perm):
        """
        Compute the probabilities of being first or second
        perm:   [0, 1, 2, 3, 4] single permutation
        """
        probabilities_first = {color: 0 for color in self.colors}
        probabilities_second = {color: 0 for color in self.colors}
        
        # for perm in perms:
        for comb in self.combinations:
            
            first, second = self._move_and_get_first_second(perm, comb)
            
            probabilities_first[first] += 1
            probabilities_second[second] += 1
            self.board.import_board_status(self.initial_board_status)
        
        return probabilities_first, probabilities_second

    def _move_and_get_first_second(self, perm, comb):
        assert self.board.turn_is_over(), 'Turn is not over'

        assert len(perm) == 5, 'Permutation must have 5 elements'
        assert len(comb) == 5, 'Combination must have 5 elements'

        # adjust the combination and permutation
        comb, perm = self._adjust_comb_perm(comb, perm)

        self.board.reset_turn()
        for i in range(len(comb)):
            self.board.move_camel(self.colors[list(perm)[i]], comb[i])
        
        self.board.update_winners()
        return self.board.get_turn_winners()

    def _adjust_comb_perm(self, comb, perm):
        """
        Check if the grey dice is present in the permutation and if the value of the grey dice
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