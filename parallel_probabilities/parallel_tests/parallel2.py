import concurrent.futures
import os

import numpy as np


class Master():
    def __init__(self):
        self.worker = Worker()
        self.array = None

    def update_array(self, array):
        self.array = array
    
    def compute(self):
        num_processes = os.cpu_count()
        with concurrent.futures.ProcessPoolExecutor(max_workers=num_processes) as executor:
            results = list(executor.map(self.worker.fun, self.array))
        return results

class Worker():
    def __init__(self):
        pass
    
    def fun(self, row):
        return sum(row)


array = np.random.randint(0, 10, (10, 3))
print(array)
num_processes = os.cpu_count()

master = Master()
master.update_array(array)
results = master.compute()

print(results)