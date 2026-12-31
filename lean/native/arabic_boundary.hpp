#pragma once

namespace hami_boundary {

constexpr bool separator(char32_t ch) {
    switch (ch) {
    case U'\n': case U'\r': case U'|': case U'؛': case U'،': case U';':
    case U'—': case U'–': case U'-': case U'?': case U'؟': case U'.':
    case U'!': case U',':
        return true;
    default:
        return false;
    }
}

constexpr bool removable(char32_t ch, bool blank, bool person) {
    if (!person && ch == U'،')
        return false;
    return blank || separator(ch);
}

// The caller provides a valid half-open interval and its whitespace classifier.
template<class Text, class Index, class Whitespace>
Index trimEnd(const Text &text, Index first, Index last, bool person, Whitespace whitespace) {
    while (last > first && removable(text[last - 1], whitespace(last - 1), person))
        --last;
    return last;
}

} // namespace hami_boundary
