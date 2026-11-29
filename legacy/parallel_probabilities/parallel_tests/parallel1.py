import concurrent.futures
import os

def square_number(n):
    return n * n

numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

# Specify the number of workers (e.g., 4 processes)
num_processes = os.cpu_count()

with concurrent.futures.ProcessPoolExecutor(max_workers=num_processes) as executor:
    results = list(executor.map(square_number, numbers))

print(results)
