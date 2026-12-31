import Hami.Sequence83
open Hami.Sequence83
def main : IO Unit := do
  let values := String.intercalate "," (table.map toString)
  IO.println ("static constexpr unsigned char predecessor[16] = {" ++ values ++ "};")
