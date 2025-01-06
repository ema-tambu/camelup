class Camel:
    def __init__(self, color):
        self.color = color
        self.position = 0
        self.camel_on_top = None
        self.camel_below = None
        self.is_first = False
        self.is_second = False

class CounterCamel:
    def __init__(self, color):
        self.color = color
        self.position = 0
        self.camel_on_top = None
        self.camel_below = None

class Cell:
    def __init__(self, number, colors = ['blue', 'green', 'red', 'yellow', 'violet']):
        self.number = number
        self.camels = [] # contains colors names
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