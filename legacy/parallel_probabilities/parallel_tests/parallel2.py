import time
initial_time = time.time()

import concurrent.futures
import os

import numpy as np


class Master():
    def __init__(self):
        self.worker = Worker(7)
        self.array = None

    def update_array(self, array):
        self.array = array
    
    def compute(self, num_processes = 1):
        # num_processes = 1# os.cpu_count()
        with concurrent.futures.ProcessPoolExecutor(max_workers=num_processes) as executor:
            results = np.array(list(executor.map(self.worker.fun, self.array)))
        return results

class Worker():
    def __init__(self, m):
        self.member1 = m
        self.member2 = 2
    
    def fun(self, row):
        print(f'member1: {self.member1}')
        print(f'member2: {self.member2}')
        sum = 0
        for i in range(row.shape[0]):
            sum += row[i]
        return sum
        # print(type(sum(row)))
        # return sum(row)

array = np.random.randint(0, 10, (10,3))
print(array)

num_processes = os.cpu_count()
print(f'Workers: {num_processes}')

master = Master()
master.update_array(array)
results = master.compute(num_processes)

print(results)
print(results.shape)

print(f"Total time: {time.time() - initial_time:.2f}s ({(time.time() - initial_time)/60:.2f}min)")