#include <iostream>
#include <string>
#include <cassert>

namespace camelup {

class Camel {
    public:
        std::string color_;
        std::size_t position_;
        std::string camel_on_top_;
        std::string camel_below_;
        bool is_first_;
        bool is_second_;
    
        Camel(const std::string color) : color_(color) {
            position_ = 0;
            camel_on_top_ = "";
            camel_below_ = "";
            is_first_ = false;
            is_second_ = false;
        }
        
        void move(const std::size_t steps, const std::string direction){
            /*
            Move the camel forward or backward by the given number of steps.
            */

            // first assert steps is in range [1, 2, 3]
            assert(steps == 1 || steps == 2 || steps == 3);
            // assert rirection is either "forward" or "backward"
            assert(direction == "forward" || direction == "backward");

            if (direction == "forward") {
                position_ += steps;
            } else {
                // assert position - steps >= 0
                assert(position_ - steps >= 0);
                position_ -= steps;
            }
            return;
        }
}; // end of class Camel

} // namespace camelup