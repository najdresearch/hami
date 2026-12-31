import Hami.Regex
open Hami.Regex

-- Postfix input from the build-time Python regex adapter. Each line is one root.
def parse (line : String) : Except String RE := do
  let mut s : List RE := []
  for token in line.trim.splitOn " " do
    match token,s with
    | "e",_ => s := .eps :: s
    | ".",b::a::rest => s := .seq a b :: rest
    | "|",b::a::rest => s := .alt a b :: rest
    | _,_ =>
      let some n := (token.drop 1).toNat? | throw "bad operand"
      match token.front with
      | 'c' => s := .atom n :: s
      | 't' => s := .test n :: s
      | 's' => s := .starChar n :: s
      | _ => throw "bad operation"
  let [r] := s | throw "bad final stack"
  return r

structure Graph where
  ids : Std.HashMap Node Nat := {}
  nodes : Array Node := #[]

def intern (node : Node) : StateM Graph Nat := do
  let g ← get
  if let some n := g.ids[node]? then return n
  let n := g.nodes.size
  set (Graph.mk (g.ids.insert node n) (g.nodes.push node))
  return n

def emit : NFA → StateM Graph Nat
  | .accept => intern (0,0,0)
  | .read a k => do intern (1,a,← emit k)
  | .check a k => do intern (2,a,← emit k)
  | .fork a b => do intern (3,← emit a,← emit b)
  | .loop a k => do intern (4,a,← emit k)

def main : IO Unit := do
  let input ← IO.getStdin
  let mut g : Graph := {}
  let mut checks : Array (Nat × RE) := #[]
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let r ← IO.ofExcept (parse line)
    let (root,next) := (emit (compile r .accept)).run g
    g := next
    checks := checks.push (root,r)
    IO.println s!"r {root}"
  let some states := decode g.nodes | throw (IO.userError "invalid graph")
  for (root,r) in checks do
    unless certified states root r do throw (IO.userError "regex certification failed")
  for (op,a,b) in g.nodes do
    IO.println s!"{op} {a} {b}"
