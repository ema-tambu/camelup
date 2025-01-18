from items import Camel, Cell
import copy

class Board:
    def __init__(self):
        self.colors = ['blue', 'green', 'red', 'yellow', 'violet', 'white', 'black']
        self.counter_colors = ['white', 'black']
        self.camels = []  # contains objects
        self.cells = []   # contains objects
        
        self.total_cells = 16

        self.init_all_camels()
        self.init_cells()
        
        # dictionary with colors as key and the number of dice rolled as value
        self.rolled_dice = {} 
    
    def init_cells(self):
        # let's consider the 1st (index 0) cell as the palm tree and the 18th cell (index 17) 
        # as the starting point for the countercamels
        for i in range(self.total_cells+2):
            self.cells.append(Cell(i)) # cells from 0 to 17 (16+2 in total)
        # initialize all the camels in the palm tree and the countercamels over the finish line
        for camel in self.camels:
            if camel.color not in self.counter_colors:
                self.cells[0].add_camel(camel.color)
            else:
                self.cells[self.total_cells+1].add_camel(camel.color)
    
    def init_all_camels(self):
        for color in self.colors:
            self.camels.append(Camel(color))
            # change the initial position of countercamels
            if color in self.counter_colors:
                self.camels[-1].position = self.total_cells + 1

    # utility function that returns (by reference) the camel object of 
    # the current "boardgame", given its color
    def color_to_object(self, color):
        return self.camels[self.colors.index(color)]
    
    # main function to move a camel
    def move_camel(self, camel, steps):
        """
        camel:  string, color of the camel to be moved [blue, green, red, yellow, violet, white, black]
        steps:  int, number of cells the camel has to move
        """
        # could be that we pass a steps = 0 while computing combinations and permutations
        if steps == 0:
            return
        assert steps in [1, 2, 3], f'Invalid dice number: {steps}'
        assert camel in self.colors, f'Invalid camel color: {camel.color}'
        assert camel not in self.rolled_dice, f'{camel} has already moved' # check if the dice has already been rolled
        assert len(self.rolled_dice) < 5, '5 dice have already been rolled' 

        # update the number of dice rolled for the camel
        self.rolled_dice[camel] = steps

        # retrieve the camel object from the color
        camel = self.color_to_object(camel)

        # check if the game ends
        if camel.color not in self.counter_colors and camel.position + steps > self.total_cells:
            print(f'{camel.color} wins!')
            # TODO: end the game, set winner
            return
        #TODO: manage the case in which a countercamel completes a complete round backwards
        if camel.color in self.counter_colors:
            assert camel.position - steps >= 0, f'Invalid move for {camel.color} from cell {camel.position} to cell {camel.position - steps}'

        # ID starting cell
        starting_cell = self.cells[camel.position]
        
        # ID destination cell. 
        # The color of the lowest camel that is moving dictates the direction
        # of all the camels on top of it (white and black could move forward while
        # colors could move backward)
        if camel.color in self.counter_colors:
            destination_cell = self.cells[camel.position - steps] # destination cell for white and black
            direction = 'backward'
        else:
            destination_cell = self.cells[camel.position + steps] # destination cell for colors
            direction = 'forward'
        
        # check if the camel to be moved has some camels below it and 
        # break the chain 
        if camel.camel_below != None:
            self.color_to_object(camel.camel_below).camel_on_top = None
            camel.camel_below = None

        # remove the camel and the camels_on_top of it from the current cell
        starting_cell.remove_camel(camel.color)
        temp = camel
        while temp.camel_on_top != None:
            temp = self.color_to_object(temp.camel_on_top)
            starting_cell.remove_camel(temp.color)

        # if there are already some camels in the destination cell
        # update the 'camel_on_top' of the most upper camel in the
        # destination cell and the 'camel_below' of the camel to be moved
        if not destination_cell.is_empty():
            # 1) retrieve the uppermost camel in the destination cell
            temp = self.color_to_object(destination_cell.camels[-1])
            while temp.camel_on_top != None:
                temp = self.color_to_object(temp.camel_on_top)
            # 2) update the camel_on_top and camel_below 
            temp.camel_on_top = camel.color
            camel.camel_below = temp.color

        # move the camel and the camels_on_top to the destination cell
        # by updating position and list of the destination cell.
        camel.move(steps, direction)   # this takes care of + or -        
        destination_cell.camels.append(camel.color)
        temp = camel
        while temp.camel_on_top != None:
            temp = self.color_to_object(temp.camel_on_top)
            temp.move(steps, direction)
            destination_cell.camels.append(temp.color)
    
    def print_board(self):
        # printing limit to avoid printing all the empty cells
        limit = -1
        for camel in self.camels:
            if camel.position > limit and camel.position < 17:
                limit = camel.position

        for cell in self.cells:
            print(f'cell {cell.number}: ', end='')
            for camel in cell.camels:
                print(f'{camel} ', end='')
            print()
            if cell.number >= limit:
                break
        print('rolled dice: ', {key: int(value) for key, value in self.rolled_dice.items()})

    def update_winners(self):
        # set all the camels to false
        for camel in self.camels:
            camel.is_first = False
            camel.is_second = False
        # search starting from the last cell
        found_first = False
        found_second = False

        # for c in range(self.total_cells + 1, -1, -1):
        for cell in reversed(self.cells):
            # cell = self.cells[c]
            # assert cell.number == c
            if not cell.is_empty() and cell.number <= self.total_cells: 
                camel = self.color_to_object(cell.camels[-1])   # select the last camel of the cell
                while camel.camel_on_top != None:   # be sure to take the one on top 
                    camel = camel.camel_on_top
                if not found_first:
                    if camel.color not in self.counter_colors:
                        camel.is_first = True
                        found_first = True
                elif not found_second:
                    if camel.color not in self.counter_colors:
                        camel.is_second = True
                        found_second = True
                
                if found_first and not found_second:
                    if camel.camel_below != None:
                        if camel.color not in self.counter_colors:
                            self.color_to_object(camel.camel_below).is_second = True
                            found_second = True
                
                if found_first and found_second:
                    break

    def get_turn_winners(self):
        first = None
        second = None
        for camel in self.camels:
            if camel.is_first and camel.position > 0:
                assert camel.color not in self.counter_colors, f'Camel {camel.color} was ranked as first'
                first = camel.color
                break
        for camel in self.camels:
            if camel.is_second and camel.position > 0:
                assert camel.color not in self.counter_colors, f'Camel {camel.color} was ranked as second'
                second = camel.color
                break
        return first, second

    def turn_is_over(self):
        # OK if no dice have been rolled yet
        if sum(self.rolled_dice.values()) == 0:
            return True
        # OR if all dice have been rolled
        for color in self.colors:
            # check if the key color is in the dictionary
            if color not in self.rolled_dice:
                return True
            if self.rolled_dice[color] == 0:
                return False
        return True
    
    def reset_turn(self):
        self.rolled_dice = {} #immutable object returned by copy
    
    def export_board_status(self):
        # create a dictionary containing the list of cells and the list of camels
        board_status = {}
        board_status['cells'] = copy.deepcopy(self.cells)
        board_status['camels'] = copy.deepcopy(self.camels)
        board_status['rolled_dice'] = copy.deepcopy(self.rolled_dice)
        return board_status

    def import_board_status(self, board_status):
        self.cells = copy.deepcopy(board_status['cells'])
        self.camels = copy.deepcopy(board_status['camels'])
        self.rolled_dice = copy.deepcopy(board_status['rolled_dice'])