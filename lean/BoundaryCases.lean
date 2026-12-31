import Hami.ArabicBoundary

open Hami.ArabicBoundary

-- The examples contain only fictional place labels and invented names.
def fixtures : List String :=
  ["", "  ", "نوفا،", "دار المثال، ", "دار المثال، الطابق الثاني.",
   "نُوفَا؛", "زائرة ـ", "عنوان مختلق؟", "ألف، باء،", "\nخط ثانٍ—\t",
   "اسم. فاصل", "فريق الاختبار،\r\n", "علامة🙂"]

def emit (person : Bool) (cells : List Cell) : IO Unit := do
  let payload := cells.flatMap fun (ch, blank) =>
    [toString ch.toNat, if blank then "1" else "0"]
  IO.println (String.intercalate " "
    ([if person then "1" else "0", toString (endOffset person cells),
      toString cells.length] ++ payload))

def main : IO Unit := do
  let vocabulary := separators ++ ['ا', 'َ', 'ـ', '🙂', 'a', '0', ' ', '\t', Char.ofNat 0xa0]
  for person in [false, true] do
    for text in fixtures do
      emit person (text.toList.map fun ch => (ch, ch.isWhitespace))
    for first in vocabulary do
      for last in vocabulary do
        for blank in [false, true] do
          emit person [('ب', false), (first, false), (last, blank)]
