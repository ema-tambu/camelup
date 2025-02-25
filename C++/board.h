#include <iostream>
#include "cell.h"
#include "camel.h"
#include <unordered_map>
#include <vector>
#include <string>
#include <algorithm>
#include <cassert>
#include <array>

namespace camelup {

class Board{
    private:
        std::vector<std::string> colors_ = {"blue", "green", "red", "yellow", "violet", "white", "black"};
        std::vector<std::string> counter_colors = {"white", "black"};
        // std::vector<camelup::Camel> camels_;
        std::unordered_map<std::string, camelup::Camel> camels_;
        std::vector<camelup::Cell> cells_;

        std::size_t total_cells_;

        std::unordered_map<std::string, int> rolled_dice_;

    
    public:

        Board(const std::size_t total_cells) : total_cells_(total_cells) {
            // initialize all camels first
            for (const auto& color : colors_) {
                camels_[color] = camelup::Camel(color);
            }
            
            // initialize the board with empty cells
            // first cell (index 0) == palm tree
            // 18th cell (index 17) == starting point counter camels
            for (std::size_t i = 0; i < total_cells_ + 2; i++) {
                cells_.push_back(camelup::Cell(i));
            }

            // add camels to the starting point
            for (const auto& color : colors_) {
                if (std::find(counter_colors.begin(), counter_colors.end(), color) != counter_colors.end()) {
                    cells_[total_cells_ + 1].add_camel(color);
                } else {
                    cells_[0].add_camel(color);
                }
            }
        }

        void move_camel(const std::string camel_color, std::size_t steps){
            /*
            Move the camel with the given color by the given number of steps.
            */
            
            if (steps == 0) { return; }
            
            // assert steps is in range [1, 2, 3]
            assert(steps == 1 || steps == 2 || steps == 3);
            // assert camel_color is in colors_
            assert(std::find(colors_.begin(), colors_.end(), camel_color) != colors_.end());
            // assert camel_color doesn't exists already in the unordered map of already rolled dice
            assert(rolled_dice_.find(camel_color) == rolled_dice_.end());
            // assert there are less than 5 elements in the unordered map of already rolled dice
            assert(rolled_dice_.size() < 5);

            // keep track of the rolled dice 
            rolled_dice_[camel_color] = steps;

            // camel object
            camelup::Camel camel = camels_[camel_color];
            
            
            // check if the game ends
            // if camel color not in counter_colors
            if (std::find(counter_colors.begin(), counter_colors.end(), camel_color) == counter_colors.end()) {
                if (camel.position_ + steps >= total_cells_) {
                    std::cout << "The game ends. " << camel_color << " wins!" << std::endl;
                    return;
                }
            }
            
            // ID starting cell
            camelup::Cell starting_cell = cells_[camel.position_];

            // ID destination cell
            std::string direction;
            camelup::Cell destination_cell;
            if (std::find(counter_colors.begin(), counter_colors.end(), camel_color) != counter_colors.end()) {
                // counter camels
                destination_cell = cells_[camel.position_ - steps];
                direction = "backward";
            } else {
                destination_cell = cells_[camel.position_ + steps];
                direction = "forward";
            }
            
            // check if the camel to be moved has some camels below it and break the chain 
            if (camel.camel_below_ != "") {
                camelup::Camel camel_below = camels_[camel.camel_below_];
                camel_below.camel_on_top_ = "";
                camel.camel_below_ = "";
            }

            // remove the camel and the camels_on_top of it from the current cell
            starting_cell.remove_camel(camel_color);
            camelup::Camel temp_camel = camel;
            while (temp_camel.camel_on_top_ != "") {
                temp_camel = camels_[temp_camel.camel_on_top_];
                starting_cell.remove_camel(temp_camel.color_);
            }

            // if there are already some camels in the destination cell
            // update the 'camel_on_top' of the most upper camel in the
            // destination cell and the 'camel_below' of the camel to be moved
            if (!destination_cell.is_empty()) {
                // 1) retrieve the uppermost camel in the destination cell
                temp_camel = camels_[destination_cell.camels_[destination_cell.camels_.size() - 1]];
                while (temp_camel.camel_on_top_ != "") {
                    temp_camel = camels_[temp_camel.camel_on_top_];
                }
                // 2) update the 'camel_on_top' and 'camel_below' 
                temp_camel.camel_on_top_ = camel_color;
                camel.camel_below_ = temp_camel.color_;
            }

            // move the camel and the camels_on_top to the destination cell
            // by updating position and list of the destination cell.
            camel.move(steps, direction);   // this takes care of +/-
            destination_cell.add_camel(camel_color);
            temp_camel = camel;
            while (temp_camel.camel_on_top_ != "") {
                temp_camel = camels_[temp_camel.camel_on_top_];
                temp_camel.move(steps, direction);
                destination_cell.add_camel(temp_camel.color_);
            }

        };  // end of move_camel function

        void print_board() const {
            /*
            Print the current state of the board.
            */
            std::size_t limit = -1;
            for (const auto& camel : camels_) {
                if ((camel.second.position_ > limit) && (camel.second.position_ < total_cells_ + 1)) {
                    limit = camel.second.position_;
                }
            }

            for (const auto& cell : cells_) {
                std::cout << "Cell " << cell.number_ << ": ";
                for (const auto& camel : cell.camels_) {
                    std::cout << camel << " ";
                }
                std::cout << std::endl;
                if (cell.number_ >= limit) {
                    break;
                }
            }
            std::cout << "Rolled dice: ";
            for (const auto& dice : rolled_dice_) {
                std::cout << dice.first << " " << dice.second << " ";
            }
            std::cout << std::endl;
            return;

        };  // end of print_board function

        void update_winners(void){
            for (auto& camel : camels_) {
                camel.second.is_first_ = false;
                camel.second.is_second_ = false;
            }

            bool found_first = false;
            bool found_second = false;
            
            // search starting from last cell
            for (std::size_t i = total_cells_; i > 0; i--) {
                camelup::Cell cell = cells_[i];
                if (!cell.is_empty() && cell.number_ <= total_cells_)
                    // loop over cell.camels_ in reverse order
                    for (auto it = cell.camels_.rbegin(); it != cell.camels_.rend(); ++it) {
                        std::string camel_color = *it;
                        camelup::Camel camel = camels_[camel_color];
                        if (!found_first) {
                            // check that the camel is not a counter camel
                            if (std::find(counter_colors.begin(), counter_colors.end(), camel_color) == counter_colors.end()) {
                                camel.is_first_ = true;
                                found_first = true;
                            }
                        } else if (!found_second) {
                            if (std::find(counter_colors.begin(), counter_colors.end(), camel_color) == counter_colors.end()) {
                                camel.is_second_ = true;
                                found_second = true;
                            }
                        }
                        if (found_first && found_second) {
                            return;
                        }
                    }
            }       

        }; // end of update_winners function

        std::array<std::string, 2> get_round_winners(void) const {
            /*
            Return the colors of the first and second camels.
            */
            std::array<std::string, 2> winners = {"", ""};
            for (const auto& camel : camels_) {
                if (camel.second.is_first_ && camel.second.position_ > 0) {
                    // assert color is not in counter colors
                    assert(std::find(counter_colors.begin(), counter_colors.end(), camel.first) == counter_colors.end());
                    winners[0] = camel.first;
                } else if (camel.second.is_second_ && camel.second.position_ > 0) {
                    assert(std::find(counter_colors.begin(), counter_colors.end(), camel.first) == counter_colors.end());
                    winners[1] = camel.first;
                }
            }
            return winners;
        };

        bool is_turn_over(void) const {
            /*
            Return True if the turn is over, False otherwise.
            */
            if (rolled_dice_.size() == 0) {
                return true;
            }
            return rolled_dice_.size() == 5;
        }; 

        void reset_turn(void) {
            /*
            Reset the board for the next turn.
            */
            rolled_dice_.clear();
        };

};  // end of class Board

} // end of namespace camelup