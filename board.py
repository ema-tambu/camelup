from items import Camel, Cell, CounterCamel
import copy

class Board:
    def __init__(self):
        self.colors = ['blue', 'green', 'red', 'yellow', 'violet']
        self.camels = []  # contains objects
        self.counter_camels = []  # contains objects
        self.cells = []   # contains objects
        self.init_camels()
        self.init_countercamels()
        self.init_cells()
        # dictionary with colors as key and the number of dice rolled as value
        self.rolled_dice = {}#color: 0 for color in self.colors}
    
    def init_cells(self):
        # let's consider the 0th cell as the palm tree
        for i in range(17):
            self.cells.append(Cell(i))
        # initialize all the camels in the palm tree
        for camel in self.camels:
            self.cells[0].add_camel(camel.color)
    
    def init_camels(self):
        for color in self.colors:
            self.camels.append(Camel(color))

    def color_to_object(self, color):
        return self.camels[self.colors.index(color)]
    
    def move_camel(self, camel, steps):
        
        assert steps in [1, 2, 3], f'Invalid dice number: {steps}'
        assert camel in self.colors, f'Invalid camel color: {camel.color}'
        assert camel not in self.rolled_dice, f'{camel} has already moved' # check if the dice has already been rolled

        # update the number of dice rolled for the camel
        self.rolled_dice[camel] = steps

        # retrieve the camel object from the color
        camel = self.color_to_object(camel)

        # check if the game ends
        if camel.position + steps >= 16:
            print(f'{camel.color} wins!')
            # TODO: end the game, compute winner
            return
        
        # ID starting cell
        starting_cell = self.cells[camel.position]
        
        # ID destination cell
        destination_cell = self.cells[camel.position + steps]
        
        # check if the camel to be moved had some camels below it and 
        # break the chain of camels
        if camel.camel_below != None:
            self.color_to_object(camel.camel_below).camel_on_top = None
            camel.camel_below = None

        # remove the camel and the camels_on_top of it from the current cell
        starting_cell.remove_camel(camel.color)
        temp = camel
        while temp.camel_on_top != None:
            temp = temp.camel_on_top
            starting_cell.remove_camel(temp.color)

        # if there are already some camels in the destination cell
        # update the 'camel_on_top' of the most upper camel in the
        # destination cell and the 'camel_below' of the camel to be moved
        if not destination_cell.is_empty():
            # 1) retrieve the uppermost camel in the destination cell
            temp = destination_cell.camels[-1]
            while self.color_to_object(temp).camel_on_top != None:
                temp = temp.camel_on_top
            # 2) update the camel_on_top and camel_below 
            self.color_to_object(temp).camel_on_top = camel
            camel.camel_below = temp

        # move the camel and the camels_on_top to the destination cell
        # update position and list of the destination cell
        camel.position += steps
        destination_cell.camels.append(camel.color)
        temp = camel
        while temp.camel_on_top != None:
            temp = temp.camel_on_top
            temp.position += steps
            destination_cell.camels.append(temp.color)
    
    def print_board(self):
        limit = -1
        for camel in self.camels:
            if camel.position > limit:
                limit = camel.position

        for cell in self.cells:
            print(f'cell {cell.number}: ', end='')
            for camel in cell.camels:
                print(f'{camel} ', end='')
            print()
            if cell.number >= limit:
                break
        print('rolled dice: ', self.rolled_dice)
    
    def update_winners(self):
        # set all the camels to false
        for camel in self.camels:
            camel.is_first = False
            camel.is_second = False
        # search starting from the last cell
        found_first = False
        found_second = False
        for c in range(16, -1, -1):
            cell = self.cells[c]
            assert cell.number == c
            if not cell.is_empty():
                camel = self.color_to_object(cell.camels[-1])
                while camel.camel_on_top != None:
                    camel = camel.camel_on_top
                if not found_first:
                    camel.is_first = True
                    found_first = True
                elif not found_second:
                    camel.is_second = True
                    found_second = True
                
                if found_first and not found_second:
                    if camel.camel_below != None:
                        self.color_to_object(camel.camel_below).is_second = True
                        found_second = True
                
                if found_first and found_second:
                    break
            

    def get_turn_winners(self):
        first = None
        second = None
        for camel in self.camels:
            if camel.is_first and camel.position > 0:
                first = camel.color
                break
        for camel in self.camels:
            if camel.is_second and camel.position > 0:
                second = camel.color
                break
        return first, second

    def turn_is_over(self):
        # check if no dice have been rolled yet
        if sum(self.rolled_dice.values()) == 0:
            return True
        # check if all dice have been rolled
        for color in self.colors:
            if self.rolled_dice[color] == 0:
                return False
        return True
    
    def reset_turn(self):
        # reset the number of dice rolled for each camel
        # for color in self.colors:
        #     self.rolled_dice[color] = 0
        self.rolled_dice = {}
    
    def export_board_status(self):
        # create a dictionary containint the list of cells and the list of camels
        board_status = {}
        board_status['cells'] = copy.deepcopy(self.cells)
        board_status['camels'] = copy.deepcopy(self.camels)
        board_status['rolled_dice'] = copy.deepcopy(self.rolled_dice)
        return board_status

    def import_board_status(self, board_status):
        self.cells = copy.deepcopy(board_status['cells'])
        self.camels = copy.deepcopy(board_status['camels'])
        self.rolled_dice = copy.deepcopy(board_status['rolled_dice'])
