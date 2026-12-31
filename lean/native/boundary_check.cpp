#include "arabic_boundary.hpp"

#include <cstdint>
#include <iostream>
#include <string>
#include <vector>

int main() {
    unsigned person, expected, n;
    unsigned cases = 0;
    while (std::cin >> person >> expected >> n) {
        if (person > 1 || expected > n || n > 4096)
            return 1;
        std::u32string text{U'X'};
        std::vector<unsigned> blanks{0};
        for (unsigned index = 0; index < n; ++index) {
            std::uint32_t code;
            unsigned blank;
            if (!(std::cin >> code >> blank) || blank > 1 || code > 0x10ffff)
                return 1;
            text.push_back(static_cast<char32_t>(code));
            blanks.push_back(blank);
        }
        text.push_back(U'Y');
        const auto end = hami_boundary::trimEnd(
            text, 1u, n + 1, person != 0, [&](unsigned index) { return blanks[index] != 0; });
        if (end != expected + 1) {
            std::cerr << "Lean/native mismatch at fixture " << cases << '\n';
            return 1;
        }
        ++cases;
    }
    if (!std::cin.eof() || cases < 1000)
        return 1;
    std::cout << "Verified " << cases << " Lean/native boundary fixtures\n";
}
