#include "utils.h"
#include "board.h"

namespace camelup{

class Probabilities{
public:

    camelup::Board board_;      // the board object is passed by copy !!!
    camelup::IntMatrix combs_;  // all possible combinations of 5 dice rolls
    camelup::IntMatrix perms_;  // all possible permutations of 5 dice rolls
    camelup::StringVector colors_;
    camelup::Probabilities probabilities_first_second_; 

    Probabilities(const camelup::Board board) : board_(board) {
        // initialize the colors
        colors_ = {"blue", "green", "red", "yellow", "violet", "white", "black"};
    }

private:

    void compute_combs_and_perms(void){
        IntVector dice = {1, 2, 3, 4, 5};
        std::size_t slots = dice.size() - 1;

    }   // end of compute_combs_and_perms function

    // Function to generate permutations

void generate_permutations(const std::vector<int>& objects, int slots) {
    // std::vector<std::vector<std::size_t>> permutations;
    camelup::IntMatrix permutations;
    
    // Create a vector to store the current permutation
    // std::vector<int> current_permutation(objects.size());
    camelup::IntMatrix current_permutation(objects.size());

    // Generate all permutations using STL
    std::vector<bool> chosen(objects.size(), false);
    std::function<void(int)> backtrack = [&](int depth) {
        if (depth == slots) {
            permutations.push_back(current_permutation);
            return;
        }
        for (size_t i = 0; i < objects.size(); ++i) {
            if (!chosen[i]) {
                chosen[i] = true;
                current_permutation[depth] = objects[i];
                backtrack(depth + 1);
                chosen[i] = false;
            }
        }
    };
    
    backtrack(0);

    // Print permutations
    std::cout << "Permutations of 6 objects in " << slots << " positions:\n";
    for (const auto& perm : permutations) {
        for (int num : perm) {
            std::cout << num << " ";
        }
        std::cout << "\n";
    }
}

};  // end of class Probabilities

} // end of namespace camelup