import numpy as np

from itertools import permutations, product

# Oggetti da 1 a 6
dice = np.array([1, 2, 3, 4, 5, 6])

# Tutte le combinazioni di 5 oggetti da 6
combinazioni = [c for c in permutations(dice, 5)]

# Converti la lista di permutazioni in una matrice NumPy (5 righe per ogni permutazione)
matrice = np.array(combinazioni)


print(matrice)  # Mostra la matrice
print(matrice.shape)  # Verifica che la matrice sia 720x5

# Genera tutte le possibili combinazioni
combinazioni_dadi = np.array(list(product([1, 2, 3, 4, 5, 6], repeat=5)))


print(combinazioni_dadi)  # Mostra le combinazioni
print(combinazioni_dadi.shape)  # Dovrebbe stampare (7776, 5)