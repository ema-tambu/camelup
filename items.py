class Camel:
    # global list for Camels
    camel_colors = ['blue', 'green', 'red', 'yellow', 'violet', 'white', 'black']
    camel_countercolors = ['white', 'black']

    def __init__(self, color):
        
        assert color in Camel.camel_colors

        self.color = color
        self.position = 0
        self.camel_on_top = None    # string, color of camel on top
        self.camel_below = None     # string, color of camel below
        self.is_first = False
        self.is_second = False

    def move(self, steps, direction):
        assert steps in [1, 2, 3], f'Invalid dice number: {steps}'
        assert direction in ['forward', 'backward'], f'Invalid direction {direction}'
        if direction == 'backward':
            assert self.position - steps > 0, f'error: camel {self.color} ends in cells {self.position-steps}'
            self.position -= steps
        else:
            self.position += steps

class Cell:
    def __init__(self, number, colors = ['blue', 'green', 'red', 'yellow', 'violet', 'white', 'black']):
        self.number = number
        self.camels = [] # contains colors strings, not names
        self.colors = colors
    
    def is_empty(self):
        return len(self.camels) == 0
    
    def add_camel(self, camel):
        assert camel in self.colors, f'{camel} is not a valid color'
        assert camel not in self.camels, f'{camel} is already in cell {self.number}, cannot add'
        self.camels.append(camel)

    def remove_camel(self, camel):
        assert camel in self.colors, f'{camel} is not a valid color'
        assert camel in self.camels, f'{camel} is not in cell {self.number}, cannot remove'
        self.camels.remove(camel)