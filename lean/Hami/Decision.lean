import Std

namespace Hami.Decision

-- The matching predicate sees one fixed glyph buffer. A substitution ends
-- selection, and the next position starts a new query on the edited buffer.
inductive Tree (R : Type) where
  | thenTry (first rest : Tree R)
  | leaf (rows : List R)
  | test (probe : Nat) (original : List R) (child : Nat → Tree R)

variable {R : Type}

def select (read : Nat → Option Nat) : Tree R → List R
  | .thenTry a b => select read a ++ select read b
  | .leaf rs => rs
  | .test p original child =>
    match read p with
    | none => original
    | some g => select read (child g)

-- None means an ambiguous skipped mark. The end of the buffer is a
-- distinct observation outside the alphabet that admits no candidate.
inductive Correct (admits : Nat → Nat → R → Bool) : List R → Tree R → Prop where
  | thenTry (xs ys a b) (first : Correct admits xs a) (rest : Correct admits ys b) :
      Correct admits (xs ++ ys) (.thenTry a b)
  | leaf (rs) : Correct admits rs (.leaf rs)
  | test (p rs child)
      (branches : ∀ g, Correct admits (rs.filter (admits p g)) (child g)) :
      Correct admits rs (.test p rs child)

theorem stable (hits gate : R → Bool) (xs : List R)
    (necessary : ∀ r ∈ xs, hits r = true → gate r = true) :
    (xs.filter gate).find? hits = xs.find? hits := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    have tail := ih (fun y hy => necessary y (by simp [hy]))
    cases h : hits x with
    | true => simp [List.find?, h, necessary x (by simp) h]
    | false => cases g : gate x <;> simp [List.find?, g, h, tail]

theorem ordered (admit : Nat → Nat → R → Bool) (read : Nat → Option Nat)
    (hit : R → Bool) (rs : List R) (t : Tree R)
    (compiled : Correct admit rs t)
    (necessary : ∀ p g r, read p = some g → hit r = true → admit p g r = true) :
    (select read t).find? hit = rs.find? hit := by
  induction compiled with
  | thenTry xs ys a b ha hb ia ib => simp [select, List.find?_append, ia, ib]
  | leaf => rfl
  | test p rows child branches ih =>
    cases h : read p with
    | none => simp [select,h]
    | some g =>
      simp only [select,h]
      exact (ih g).trans (stable hit _ rows (fun r _ => necessary p g r h))

-- Sparse rows store only nonzero destinations in glyph order.
theorem rank (before after : List Nat) (target : Nat) (h : target ≠ 0) :
    let keep := fun x : Nat => x != 0
    ((before ++ target :: after).filter keep)[(before.filter keep).length]? = some target := by
  simp [List.filter_append,h]
end Hami.Decision

namespace Hami.Decision
variable {G : Type}

-- The interpreter skips filtered marks unconditionally. A formatting
-- glyph may also be skipped, depending on the current predicate.
def matchesContext (skip optional : G → Bool) : List G → List (G → Bool) → Bool
  | _, [] => true
  | [], _ :: _ => false
  | g :: gs, t :: ts =>
    if skip g || (optional g && !(t g)) then matchesContext skip optional gs (t :: ts)
    else t g && matchesContext skip optional gs ts

-- A probe uses zero-based distance. Return true when the tree must defer
-- to the unfiltered leaf. Both sides use the same logic in traversal order.
def passes (skip optional : G → Bool) : List G → List (G → Bool) → Nat → Bool
  | _, [], _ => true
  | [], _ :: _, _ => false
  | g :: gs, t :: ts, d =>
    if skip g then passes skip optional gs (t :: ts) d
    else if optional g then true
    else match d with
      | 0 => t g
      | k+1 => passes skip optional gs ts k

theorem probe_necessary (skip optional : G → Bool) (xs : List G)
    (tests : List (G → Bool)) (d : Nat)
    (h : matchesContext skip optional xs tests = true) :
    passes skip optional xs tests d = true := by
  induction xs generalizing tests d with
  | nil => cases tests <;> simp_all [matchesContext, passes]
  | cons g gs ih =>
    cases tests with
    | nil => simp [passes]
    | cons t ts =>
      by_cases s : skip g = true
      · simp [matchesContext, s] at h
        simpa [passes, s] using ih _ d h
      by_cases o : optional g = true
      · simp [passes, s, o]
      simp [matchesContext, s, o] at h
      cases d with
      | zero => simp [passes, s, o, h.1]
      | succ n => simpa [passes, s, o] using ih _ n h.2
end Hami.Decision
