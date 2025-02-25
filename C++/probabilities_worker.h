#include "board.h"
#include "utils.h"

namespace camelup{

class ProbabilitiesWorker{

    public:
        camelup::Board board_;
        camelup::IntMatrix combs_;
        camelup::StringVector colors_;


        ProbabilitiesWorker(const camelup::Board board) : board_(board) {
            // the board object is passed by copy !!!
            // initialize the colors
            colors_ = {"blue", "green", "red", "yellow", "violet", "white", "black"};
        }

        camelup::Probabilities compute_probabilities(camelup::IntVector perm){
            std::unordered_map<std::string, std::size_t> probabilities_first;
            std::unordered_map<std::string, std::size_t> probabilities_second;
            for (const auto& color : colors_) {
                probabilities_first[color] = 0;
                probabilities_second[color] = 0;
            }
            for (const auto& comb : combs_){
                // back up the board status
                camelup::Board board_copy = board_;
                // move the camels according to the permutation
                camelup::StringArray FirstSecond = move_and_get_first_second(perm, comb);
                probabilities_first[FirstSecond[0]] += 1;
                probabilities_second[FirstSecond[1]] += 1;
                // restore the board status
                board_ = board_copy;
            }

        }   // end of compute_probabilities function


    private:

        camelup::StringArray move_and_get_first_second(camelup::IntVector perm, camelup::IntVector comb){
            /*
            Move the camels according to the permutation and the combination.
            Return the colors of the first and second camels.
            */

            // assert turn is over
            assert(board_.is_turn_over());
            // assert perm.size() == 5
            assert(perm.size() == 5);
            // assert comb.size() == 5
            assert(comb.size() == 5);
            
            camelup::StringVector FirstSecond;

            // adjust the combination and the permutation
            auto [comb, perm] = adjust_comb_perm(perm, comb);

            board_.reset_turn();
            for (std::size_t i = 0; comb.size(); i++){
                std::size_t steps = perm[i];
                std::string camel_color = colors_[comb[i]];
                board_.move_camel(camel_color, steps);
            }

            board_.update_winners();
            return board_.get_round_winners();
        }   // end of move_and_get_first_second function

        camelup::IntPair adjust_comb_perm(camelup::IntVector perm, camelup::IntVector comb){
            /*
            Check if the grey dice is present in the permutation and if the value of the grey dice
            is greater than 3. If so, then the grey dice is replaced with a 6 (becomes black), 
            otherwise it remains a 5 (remains white).
            After that, the combination is remapped from 1-6 to 1-3.
            */
            auto it = std::find(perm.begin(), perm.end(), 5);
            if (it != perm.end()) {
                int grey_dice = std::distance(perm.begin(), it);
                if (comb[grey_dice] > 3) {
                    perm[grey_dice] = 6;
                }
            }

            // Remap comb (1->6 to 1->3 using modular arithmetic)
            for (std::size_t i = 0; i < comb.size(); i++){
                comb[i] = (comb[i] - 1) % 3 + 1;
            }

            return {comb, perm};
            }   // end of adjust_comb_perm function


};  // end of class ProbabilitiesWorker

} // end of namespace camelup