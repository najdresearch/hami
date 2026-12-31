import Hami.Routing84
open Hami.Routing84

def numbers (line : String) := (line.splitOn " ").map String.toNat!

def main (args : List String) : IO Unit := do
  let lines := (← IO.FS.lines args.head!)
  let cls :: count :: roots := numbers lines[0]! | throw (IO.userError "graph")
  let mut nodes := #[]
  for line in lines.extract 1 lines.size do
    let [op,x,y] := numbers line | throw (IO.userError "node")
    unless op < 10 && x < count && y < 65536 && (op != 1 || y < cls) &&
        (op != 3 || y < 6) && ((op != 2 && op < 6) || y < count) do
      throw (IO.userError "invalid transition")
    nodes := nodes.push (Node.mk op x y)
  unless nodes.size == count && count < 65536 && cls < 65536 && nodes[0]!.op == 0 do
    throw (IO.userError "invalid size")
  let graph := fun i => nodes[i]!
  for start in roots do
    unless start < count do throw (IO.userError "bad entry")
    let mut todo := [start]
    let mut seen := []
    while !todo.isEmpty do
      let i := todo.head!
      todo := todo.tail!
      unless seen.contains i do
        seen := i :: seen
        todo := next (graph i) ++ todo
    unless seen.contains start && closed graph seen do throw (IO.userError "closure")
    let ids := (heads graph seen).eraseDups
    IO.println (String.intercalate " " ((start :: (nullable graph seen).toNat :: ids).map toString))
