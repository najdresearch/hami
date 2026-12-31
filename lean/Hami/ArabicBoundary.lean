import Std

set_option warningAsError true

namespace Hami.ArabicBoundary

def separators : List Char :=
  ['\n', '\r', '|', '؛', '،', ';', '—', '–', '-', '?', '؟', '.', '!', ',']

def removable (person : Bool) (ch : Char) (blank : Bool) : Bool :=
  if !person && ch == '،' then false
  else blank || separators.contains ch

abbrev Cell := Char × Bool

def trimRev (person : Bool) : List Cell → List Cell
  | [] => []
  | c :: rest =>
    if removable person c.1 c.2 then trimRev person rest else c :: rest

def endOffset (person : Bool) (cells : List Cell) : Nat :=
  (trimRev person cells.reverse).length

theorem address_comma_protected (blank : Bool) :
    removable false '،' blank = false := by rfl

theorem trim_only_removable (person : Bool) (cells : List Cell) :
    ∃ removed, cells = removed ++ trimRev person cells ∧
      ∀ c ∈ removed, removable person c.1 c.2 = true := by
  induction cells with
  | nil => exact ⟨[], rfl, by simp⟩
  | cons c rest ih =>
    cases h : removable person c.1 c.2 with
    | false => exact ⟨[], by simp [trimRev, h], by simp⟩
    | true =>
      obtain ⟨removed, split, safe⟩ := ih
      refine ⟨c :: removed, ?_, ?_⟩
      · simp only [trimRev, h, if_true, List.cons_append]
        exact congrArg (List.cons c) split
      · intro item member
        rcases List.mem_cons.mp member with rfl | member
        · exact h
        · exact safe item member

theorem retains_protected (person : Bool) (cells : List Cell) (c : Cell)
    (present : c ∈ cells) (keptByRule : removable person c.1 c.2 = false) :
    c ∈ trimRev person cells := by
  obtain ⟨removed, split, safe⟩ := trim_only_removable person cells
  rw [split] at present
  rcases List.mem_append.mp present with erased | kept
  · have removedValue := safe c erased
    simp [keptByRule] at removedValue
  · exact kept

theorem endOffset_bounded (person : Bool) (cells : List Cell) :
    endOffset person cells ≤ cells.length := by
  obtain ⟨removed, split, _⟩ := trim_only_removable person cells.reverse
  have lengths := congrArg List.length split
  simp only [List.length_reverse, List.length_append] at lengths
  unfold endOffset
  omega

end Hami.ArabicBoundary
