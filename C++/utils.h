#include <array>
#include <unordered_map>
#include <vector>
#include <string>
#include <cassert>
#include <algorithm>
#include <functional>

namespace camelup {
    typedef std::array<std::unordered_map<std::string, std::size_t>, 2> Probabilities;
    typedef std::vector<std::size_t> IntVector;
    typedef std::vector<std::string> StringVector;
    typedef std::array<std::string, 2> StringArray;
    typedef std::pair<IntVector, IntVector> IntPair;
    typedef std::vector<IntVector> IntMatrix;
}