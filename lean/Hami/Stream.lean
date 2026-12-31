import Std

namespace Hami.Stream

-- Character indices after pointwise expansion. Erased characters emit no index.
def project (source : Nat → Nat) (a b : Nat) :=
  (source a, source (b-1) + 1)

theorem project_bounds (source : Nat → Nat) (n len a b : Nat)
    (mono : ∀ i j, i ≤ j → j < n → source i ≤ source j)
    (bound : ∀ i, i < n → source i < len)
    (lo : a < b) (hi : b ≤ n) :
    (project source a b).1 < (project source a b).2 ∧
    (project source a b).2 ≤ len ∧
    ∀ i, a ≤ i → i < b →
      (project source a b).1 ≤ source i ∧ source i < (project source a b).2 := by
  simp only [project]
  have := mono a (b-1) (by omega) (by omega)
  have := bound (b-1) (by omega)
  refine ⟨by omega, by omega, ?_⟩
  intro i ha hb
  exact ⟨mono a i ha (by omega), Nat.lt_succ_of_le (mono i (b-1) (by omega) (by omega))⟩

structure Span where
  start : Nat
  stop : Nat
  kind : Nat

def paint (labels : Nat → Option Nat) (s : Span) (i : Nat) : Option Nat :=
  if s.start ≤ i ∧ i < s.stop then some s.kind else labels i

theorem paint_preserves (spans : List Span) (labels : Nat → Option Nat)
    (i : Nat) (masked : labels i ≠ none) : spans.foldl paint labels i ≠ none := by
  induction spans generalizing labels with
  | nil => exact masked
  | cons s ss ih =>
    apply ih
    unfold paint
    split <;> simp_all

theorem last_wins (spans : List Span) (labels : Nat → Option Nat)
    (s : Span) (i : Nat) (h : s.start ≤ i ∧ i < s.stop) :
    (spans ++ [s]).foldl paint labels i = some s.kind := by
  simp [List.foldl_append,paint,h]

-- Bits denote a document label, the two lower thresholds and the two
-- higher thresholds. Native code supplies the comparisons on integer margins.
def adjacent (i : Nat) : Bool :=
  decide (i%8=7 ∨ i/8%4=3)

theorem adjacent_correct (label : Bool) (x y : Nat) :
    let bits := label.toNat + 2*(decide (min x y ≥ 5000)).toNat +
      4*(decide (x+y ≥ 21000)).toNat + 8*(decide (min x y ≥ 12000)).toNat +
      16*(decide (x+y ≥ 56000)).toNat
    adjacent bits = true ↔
      (label = true ∧ min x y ≥ 5000 ∧ x+y ≥ 21000) ∨
      (min x y ≥ 12000 ∧ x+y ≥ 56000) := by
  have finite : ∀ a b c d e : Bool,
      adjacent (a.toNat + 2*b.toNat + 4*c.toNat + 8*d.toNat + 16*e.toNat) = true ↔
      (a = true ∧ b = true ∧ c = true) ∨ (d = true ∧ e = true) := by decide
  simp only [finite,decide_eq_true_eq]

-- A separator or column-count change invalidates the active header.
def reuse (i : Nat) := decide (i=3)
theorem reuse_correct (sep width : Bool) :
    reuse (sep.toNat + 2*width.toNat) = true ↔ sep = true ∧ width = true := by
  cases sep <;> cases width <;> decide

end Hami.Stream
