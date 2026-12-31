import Hami.Safety92

open Safety92

-- Consume only normalized message and template digests, never raw messages.
def main (args : List String) : IO Unit := do
  let [past, fresh] := args | throw (IO.userError "expected prior and fresh key files")
  let old ← IO.FS.lines past
  let ids ← IO.FS.lines fresh
  let seen := Std.HashSet.ofList old.toList
  if old.isEmpty || ids.isEmpty || ids.size != (Std.HashSet.ofList ids.toList).size ||
      !(separated seen.contains ids.toList) then
    throw (IO.userError "digest sets are empty, overlapping or duplicated")
  IO.println s!"Checked {ids.size} fresh keys against {seen.size} exclusions"
