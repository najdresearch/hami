import Hami.Tagged
open Hami.Tagged

def identitySummary : Summary := phases.map fun x => [x]
def edge (t : Event) : Summary := phases.map fun x => [advance x t]
def either (x y : Summary) : Summary :=
  phases.map fun p => lookup x p ++ lookup y p

def check (data : ByteArray) (roots atoms : Nat) (leads : Array (List Nat)) : Except String Unit := do
  let word := fun (i : Nat) => data[2*i]!.toNat + 256 * data[2*i+1]!.toNat
  unless data.size % 6 == 0 && data.size / 6 > roots do throw "bad size"
  let mut states := #[identitySummary]
  -- A RUN stores its limit in a data word shaped like a character
  -- instruction. It must never execute as one unless its index is valid.
  let mut executable := #[true]
  -- Compute a conservative FIRST set independently of the Python compiler.
  -- Lookaround does not consume. A nullable call can reach its continuation.
  let mut first : Array (List Nat) := #[[]]
  let mut widths : Array Nat := #[0]
  for i in [roots+1:data.size/6] do
    let op := word (3*i)
    let a := word (3*i+1)
    let b := word (3*i+2)
    let tag := op % 16
    unless b < states.size do throw "nondecreasing edge"
    if tag == 1 || tag == 7 || tag == 8 || tag == 10 then
      unless a < states.size do throw "nondecreasing branch"
    unless tag == 7 || tag == 8 || tag == 9 || op < 16 do throw "bad opcode flags"
    let mut ok := executable[b]!
    let mut width := widths[b]!
    if tag == 0 then
      ok := ok && a < atoms
      width := width + 1
    if tag == 1 || tag == 7 || tag == 8 || tag == 10 then
      ok := ok && executable[a]!
      if tag == 1 then width := min width widths[a]!
      if tag == 10 then width := width + widths[a]!
    let next := states[b]!
    let mut out := next
    let mut start := first[b]!
    if tag == 0 then start := [a]
    if tag == 1 then start := first[a]! ++ start
    if tag == 10 then
      start := if widths[a]! == 0 then first[a]! ++ start else first[a]!
    match tag with
    | 0 => out := compose (edge .consume) next
    | 1 => out := either states[a]! next
    | 2 => out := compose (edge .opening) next
    | 3 => out := compose (edge .closing) next
    | 4 | 5 | 6 | 7 | 8 => pure ()
    | 9 =>
      let j := 3*(roots+b)
      unless b > 0 && word j == 0 && a < atoms && op/16 <= word (j+1) do
        throw "bad greedy range"
      ok := executable[word (j+2)]!
      width := widths[word (j+2)]! + op/16
      start := if op/16 == 0 then a :: first[word (j+2)]! else [a]
      let after := states[word (j+2)]!
      out := compose (edge .consume) after
      if op/16 == 0 then out := either after out
    | 10 => out := compose states[a]! next
    | _ => throw "bad opcode"
    first := first.push start.eraseDups
    executable := executable.push ok
    widths := widths.push width
    states := states.push (out.map List.eraseDups)
  for i in [0:roots] do
    let pc := word (3*i)
    unless pc < states.size && word (3*i+1) < leads.size && word (3*i+2) > 0 do
      throw "bad entry point"
    unless executable[pc]! && word (3*i+2) <= widths[pc]! do
      throw "invalid predicate or unsafe minimum search width"
    let group := leads[word (3*i+1)]!
    unless first[pc]!.all group.contains && group.all (fun p => p < atoms) do
      throw s!"missing or invalid first predicate at rule {i}"
    unless lookup states[pc]! .before == [.closed] do
      throw s!"invalid capture at rule {i}"
  return ()

def main (args : List String) : IO Unit := do
  let [path, roots, atoms, leads] := args | throw (IO.userError "expected graph and dimensions")
  let data ← IO.FS.readBinFile path
  let groups ← IO.FS.lines leads
  let rows := groups.map fun line => (line.splitOn ",").map String.toNat!
  match check data roots.toNat! atoms.toNat! rows with
  | .ok _ => IO.println s!"Audited {roots} tagged entry points"
  | .error msg => throw (IO.userError msg)
