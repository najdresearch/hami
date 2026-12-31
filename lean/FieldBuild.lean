import Hami.Tagged
import Hami.Shared
import Hami.Stream
import Hami.Fields
open Hami.Fields

def emit (name : String) (size : Nat) (value : Nat → Nat) : IO Unit := do
  let values := (List.range size).map (fun i => toString (value i))
  IO.println ("static const unsigned char " ++ name ++ "[]={" ++ String.intercalate "," values ++ "};")

def main : IO Unit := do
  emit "phoneStep" 17 phoneStep
  emit "phoneAccept" 17 (fun i => (phone i).toNat)
  emit "checkStep" 200 checkEntry
  emit "monthDays" 4800 calendarEntry
  emit "adjacentAccept" 32 (fun i => (Hami.Stream.adjacent i).toNat)
  emit "reuseHeader" 4 (fun i => (Hami.Stream.reuse i).toNat)
  emit "joinForm" 16 Hami.Shared.joinForm
  emit "assertionAccept" 4 Hami.Tagged.decision
