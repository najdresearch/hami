import Hami.Safety92

namespace Policy93
open Safety92

-- Reject only unprotected candidates. The contextual model can propose any
-- spans and veto any unlocked span, even when the two models disagree.
def select (locked reject : Span → Bool) (base extra : List Span) :=
  (base.filter fun s => locked s || !(reject s)) ++ extra

def resolve (locked reject : Span → Bool) (base extra : List Span) :=
  (select locked reject base extra).foldl (fun acc x => insertSpan x acc) []

theorem locked_survives (lock veto : Span → Bool) (base extra : List Span)
    (s : Span) (member : s ∈ base) (guard : lock s = true) :
    contained s (resolve lock veto base extra) := by
  intro i hi
  apply (merge_exact _ _ i).mpr
  exact Or.inl ⟨s, List.mem_append_left _ (List.mem_filter.mpr ⟨member, by simp [guard]⟩), hi⟩

theorem no_invented_coverage (lock veto : Span → Bool) (base extra : List Span)
    (i : Nat) (hit : covers (resolve lock veto base extra) i) :
    covers (base ++ extra) i := by
  rw [resolve, merge_exact] at hit
  rcases hit with ⟨s,mem,h⟩ | ⟨_,bad,_⟩
  · refine ⟨s,?_,h⟩
    rcases List.mem_append.mp mem with m | m
    · exact List.mem_append_left _ (List.mem_filter.mp m).1
    · exact List.mem_append_right _ m
  · simp at bad

-- No new misses if every previously covered required position lies in a locked span.
theorem no_regression (lock veto : Span → Bool) (base extra : List Span)
    (gold : List Nat) (safety : ∀ i ∈ gold, covers base i →
      ∃ s ∈ base, lock s = true ∧ inside s i)
    (i : Nat) (g : i ∈ gold) (old : covers base i) :
    covers (resolve lock veto base extra) i := by
  obtain ⟨s,mem,l,h⟩ := safety i g old
  exact locked_survives lock veto base extra s mem l i h

-- Checking a ratio on an empty stratum must never signal success.
def belowFive (alarms clean : Nat) := decide (20 * alarms < clean)
theorem belowFive_spec (a n : Nat) :
    belowFive a n = true ↔ 0 < n ∧ 100 * a < 5 * n := by
  simp [belowFive]
  omega
end Policy93
