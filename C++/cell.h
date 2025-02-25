#include <vector>
#include <iostream>
#include <cassert>
#include <algorithm>

namespace camelup {

class Cell{
    public:
        std::size_t number_;
        std::vector<std::string> camels_;
        std::vector<std::string> colors_;
    
        //default constructor 
        Cell()  = default;
        //constructor with number
        Cell(const std::size_t number) : number_(number) {
            camels_ = {};
            colors_ = {"blue", "green", "red", "yellow", "violet", "white", "black"};
        }

        bool is_empty() const {
            return camels_.empty();
        }

        void add_camel(const std::string camel_color){
            /*
            Add a camel to the current cell.
            */
            // assert camel_color is in colors_
            assert(std::find(colors_.begin(), colors_.end(), camel_color) != colors_.end());
            // assert camel is not already in the current cell
            assert(std::find(camels_.begin(), camels_.end(), camel_color) == camels_.end());
            camels_.push_back(camel_color);
            return;
        }

        void remove_camel(const std::string camel_color){
            /*
            Remove a camel from the current cell.
            */
            // assert camel is in the current cell
            assert(std::find(camels_.begin(), camels_.end(), camel_color) != camels_.end());
            camels_.erase(std::remove(camels_.begin(), camels_.end(), camel_color), camels_.end());
            return;
        }
};
} // end of namespace camelup