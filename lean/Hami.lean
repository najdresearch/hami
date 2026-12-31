import Lean.Data.Json

namespace Hami

-- Atom indexes refer to the token/regex frontend's left, value and right tests.
structure Rule where
  kind : String
  left : Nat
  value : Nat
  right : Nat
  contextual : Bool
  deriving Lean.FromJson, DecidableEq

structure Candidate where
  size : Nat
  start : Nat
  stop : Nat
  kind : String
  facts : List Nat
  privateDate : Bool
  nameField : Bool
  medical : Bool
  home : Bool
  cut : Nat
  deriving Lean.FromJson

def veto (c : Candidate) : Bool :=
  (c.kind == "DATE" && c.privateDate) || (c.kind == "PERSON" && c.nameField)

def contextVeto (c : Candidate) : Bool :=
  (c.kind == "DATE" && c.medical) ||
  ((c.kind == "PERSON" || c.kind == "LOCATION") && c.home)

def fires (c : Candidate) (r : Rule) : Bool :=
  c.facts.contains r.value && c.facts.contains r.left && c.facts.contains r.right &&
  r.kind == c.kind && (!r.contextual || !contextVeto c)

-- Specialize once per entity type. Keep the interpreter as the specification.
def compile (rules : List Rule) (kind : String) :=
  rules.filter (fun r => r.kind == kind)

theorem compile_correct (rs : List Rule) (c : Candidate) :
    (compile rs c.kind).any (fires c) = rs.any (fires c) := by
  induction rs with
  | nil => rfl
  | cons r rs ih =>
    unfold compile at *
    by_cases h : r.kind = c.kind
    · simp [h, ih]
    · simp [h, ih, fires]

-- Output is the retained half-open interval [first,stop), or none.
abbrev Span := Nat × Nat × String

def decideSpan (rules : String → List Rule) (c : Candidate) : Option Span :=
  if c.start < c.stop ∧ c.stop ≤ c.size then
    if veto c then some (c.start,c.stop,c.kind)
    else if c.stop - c.start ≤ 80 ∧ (rules c.kind).any (fires c) then none
    else if c.kind = "PERSON" ∧ c.start < c.cut ∧ c.cut < c.stop ∧
        (c.stop - c.cut = 8 ∨ c.stop - c.cut = 9) ∧
        (rules "PERSON_PREFIX").any (fires { c with kind := "PERSON_PREFIX" }) then
      some (c.cut,c.stop,if c.stop - c.cut = 8 then "ADDRESS" else "ID")
    else some (c.start,c.stop,c.kind)
  else none

theorem decision_equivalent (rs : List Rule) (c : Candidate) :
    decideSpan (compile rs) c = decideSpan (fun _ => rs) c := by
  unfold decideSpan
  rw [compile_correct rs c, compile_correct rs {c with kind := "PERSON_PREFIX"}]

theorem bounded (p : String → List Rule) (c : Candidate) (a b : Nat) (k : String)
    (h : decideSpan p c = some (a,b,k)) :
    c.start ≤ a ∧ a < b ∧ b = c.stop ∧ b ≤ c.size := by
  unfold decideSpan at h
  repeat' split at h
  all_goals simp at h <;> omega

theorem protected_span (p : String → List Rule) (c : Candidate)
    (valid : c.start < c.stop ∧ c.stop ≤ c.size) (keep : veto c = true) :
    decideSpan p c = some (c.start,c.stop,c.kind) := by
  simp [decideSpan, valid, keep]

theorem no_overlap (p : String → List Rule) (x y : Candidate)
    (ordered : x.stop ≤ y.start) (a b d e : Nat) (k l : String)
    (hx : decideSpan p x = some (a,b,k)) (hy : decideSpan p y = some (d,e,l)) :
    b ≤ d := by
  have := bounded p x a b k hx
  have := bounded p y d e l hy
  omega

end Hami

namespace Hami

-- Materialize hot buckets outside the message loop, with a general fallback.
def index (rs : List Rule) : String → List Rule :=
  let person := compile rs "PERSON"
  let loc := compile rs "LOCATION"
  let date := compile rs "DATE"
  let other := compile rs "PII"
  let code := compile rs "PERSON_PREFIX"
  fun k =>
    if k = "PERSON" then person
    else if k = "LOCATION" then loc
    else if k = "DATE" then date
    else if k = "PII" then other
    else if k = "PERSON_PREFIX" then code
    else compile rs k

theorem index_correct (rs : List Rule) : index rs = compile rs := by
  funext k
  unfold index
  repeat' split
  all_goals simp_all

theorem optimized_correct (rs : List Rule) (c : Candidate) :
    decideSpan (index rs) c = decideSpan (fun _ => rs) c := by
  rw [index_correct, decision_equivalent]

theorem private_date (p : String → List Rule) (c : Candidate)
    (valid : c.start < c.stop ∧ c.stop ≤ c.size)
    (kind : c.kind = "DATE") (sensitive : c.privateDate = true) :
    decideSpan p c = some (c.start,c.stop,c.kind) :=
  protected_span p c valid (by simp [veto,kind,sensitive])

end Hami

namespace Hami

theorem explicit_name (p : String → List Rule) (c : Candidate)
    (valid : c.start < c.stop ∧ c.stop ≤ c.size)
    (kind : c.kind = "PERSON") (field : c.nameField = true) :
    decideSpan p c = some (c.start,c.stop,c.kind) :=
  protected_span p c valid (by simp [veto,kind,field])

theorem guarded_context (c : Candidate) (r : Rule)
    (guarded : contextVeto c = true) (context : r.contextual = true) :
    fires c r = false := by
  simp [fires, guarded, context]

theorem trim_keeps_code (p : String → List Rule) (c : Candidate) (a b : Nat) (k : String)
    (h : decideSpan p c = some (a,b,k)) (trim : c.start < a) :
    a = c.cut ∧ b = c.stop ∧
    ((b - a = 8 ∧ k = "ADDRESS") ∨ (b - a = 9 ∧ k = "ID")) := by
  unfold decideSpan at h
  repeat' split at h
  all_goals simp at h <;> first | omega | (obtain ⟨rfl,rfl,rfl⟩ := h; simp_all <;> omega)

end Hami


namespace Hami

def fast (p : String → List Rule) (c : Candidate) : Option Span :=
  if c.facts.isEmpty then decideSpan (fun _ => []) c else decideSpan p c

theorem empty_facts (rs : List Rule) (c : Candidate) (h : c.facts = []) :
    rs.any (fires c) = false := by
  induction rs with
  | nil => rfl
  | cons r rs ih => simp [fires,h] at *

theorem fast_correct (rs : List Rule) (c : Candidate) :
    fast (index rs) c = decideSpan (fun _ => rs) c := by
  unfold fast
  split
  · rename_i h
    simp at h
    unfold decideSpan
    rw [empty_facts rs c h, empty_facts rs {c with kind := "PERSON_PREFIX"} h]
    rfl
  · exact optimized_correct rs c

end Hami
