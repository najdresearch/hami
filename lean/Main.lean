import Hami.Machine
open Lean Hami

structure Batch where
  rules : List Rule
  cases : Array Candidate
  deriving FromJson

@[noinline] def timeBatch (f : Candidate → Option Span) (xs : Array Candidate) :
    IO (Array (Option Span) × Nat) := do
  let t ← IO.monoNanosNow
  let out := xs.map f
  let dt := (← IO.monoNanosNow) - t
  return (out, dt)

def main (args : List String) : IO Unit := do
  let raw ← (← IO.getStdin).getLine
  let batch : Batch ← IO.ofExcept (Json.parse raw >>= fromJson?)
  let table := Machine.build batch.rules
  let (actual, _) ← timeBatch (Machine.run table) batch.cases
  if args == ["--once"] then
    IO.println (toJson actual).compress
    return
  let p := index batch.rules
  let mut times := #[]
  let mut indexed := #[]
  let mut baseline := #[]
  for _ in [:7] do
    let (expected, rawNs) ← timeBatch (decideSpan (fun _ => batch.rules)) batch.cases
    let (prev, prevNs) ← timeBatch (fast p) batch.cases
    let (out, dt) ← timeBatch (Machine.run table) batch.cases
    unless out == expected && out == actual && out == prev do
      throw (IO.userError "compiler mismatch")
    times := times.push dt
    indexed := indexed.push prevNs
    baseline := baseline.push rawNs
  IO.println (Json.mkObj [("out",toJson actual),("ns",toJson times),
    ("states",toJson table.toList),("indexed",toJson indexed),
    ("baseline",toJson baseline)]).compress
