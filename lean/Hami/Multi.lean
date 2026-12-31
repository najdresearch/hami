import Std

namespace Hami.Multi

-- An event is one input position. A lane stores the next eligible
-- offset and the (reverse) trace of accepted capture registers.
structure Lane (α : Type) where
  cursor : Nat
  hits : List α

variable {α ι : Type}
abbrev Matcher (ι α : Type) := ι → Nat → Option (Nat × α)

def step (matchAt : Matcher ι α) (r : ι) (s : Lane α) (i : Nat) : Lane α :=
  if i < s.cursor then s
  else match matchAt r i with
    | none => s
    | some (stop, capture) => ⟨stop, capture :: s.hits⟩

def dispatch (active : ι → Nat → Bool) (matchAt : Matcher ι α)
    (state : ι → Lane α) (i : Nat) (r : ι) : Lane α :=
  if active r i then step matchAt r (state r) i else state r

-- No disjointness assumption on rules. Even overlapping predicates and
-- captures with different end positions advance independent cursors.
theorem projection (active : ι → Nat → Bool) (matchAt : Matcher ι α)
    (necessary : ∀ r i, active r i = false → matchAt r i = none)
    (indices : List Nat) (state : ι → Lane α) (r : ι) :
    indices.foldl (dispatch active matchAt) state r =
      indices.foldl (step matchAt r) (state r) := by
  induction indices generalizing state with
  | nil => rfl
  | cons i rest ih =>
    simp only [List.foldl_cons, ih]
    have h : dispatch active matchAt state i r = step matchAt r (state r) i := by
      cases hh : active r i with
      | true => simp [dispatch, hh]
      | false => simp [dispatch, hh, step, necessary r i hh]
    rw [h]

-- Columns store the union of all first predicates for each group.
theorem transpose (live : UInt64) (column : UInt64) (bit : Nat) :
    (live &&& column).toBitVec.getLsbD bit =
      (live.toBitVec.getLsbD bit && column.toBitVec.getLsbD bit) := by
  simp

theorem grouped (leads : ι → List (Nat → Bool)) (key : ι → ι)
    (matchAt : Matcher ι α)
    (necessary : ∀ r i endPos hit, matchAt r i = some (endPos,hit) →
      ∃ p ∈ leads (key r), p i = true)
    (indices : List Nat) (state : ι → Lane α) (r : ι) :
    indices.foldl (dispatch (fun k i => (leads (key k)).any (· i)) matchAt) state r =
      indices.foldl (step matchAt r) (state r) := by
  apply projection
  intro k i h
  cases e : matchAt k i with
  | none => rfl
  | some pair =>
    obtain ⟨p,hp,htrue⟩ := necessary k i pair.1 pair.2 e
    have ha : (leads (key k)).any (· i) = true := List.any_eq_true.mpr ⟨p,hp,htrue⟩
    simp [ha] at h

end Hami.Multi
