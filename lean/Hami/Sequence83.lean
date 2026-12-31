import Std

namespace Hami.Sequence83

/-- Scores for outside, begin and inside, including transition weights. -/
structure Scores where
  o : Int
  b : Int
  i : Int

inductive Tag where
  | outside | beginTag | inside
  deriving DecidableEq, Repr
open Tag

def score (s : Scores) : Tag → Int
  | outside => s.o
  | beginTag => s.b
  | inside => s.i

def rank : Tag → Nat
  | outside => 0
  | beginTag => 1
  | inside => 2

def legal (prev next : Tag) : Prop := next ≠ inside ∨ prev ≠ outside

/-- The native decoder visits legal predecessors in order and only
    changes its incumbent on strict improvement. -/
def pick (s : Scores) (next : Tag) : Tag :=
  if next = inside ∨ s.b > s.o then
    if s.i > s.b then inside else beginTag
  else if s.i > s.o then inside else outside

theorem best (s : Scores) (next other : Tag) (h : legal other next) :
    legal (pick s next) next ∧
    score s other ≤ score s (pick s next) ∧
    (score s other = score s (pick s next) → rank (pick s next) ≤ rank other) := by
  cases next <;> cases other <;> simp [pick, legal] at * <;>
    (repeat' split) <;> simp [rank, score] <;> omega

theorem predecessor (s : Scores) (next : Tag) : legal (pick s next) next :=
  (best s next beginTag (Or.inr (by decide))).1

def step (s : Scores) (next : Tag) (emission : Int) :=
  score s (pick s next) + emission

theorem recurrence (s : Scores) (next : Tag) (e : Int) :
    step s next e =
    (if next = inside then max s.b s.i else max (max s.o s.b) s.i) + e := by
  cases next <;> simp [step, pick] <;> (repeat' split) <;> simp [score] <;> omega

-- Backtracking visits the transition rows in reverse token order.
def trace : List (Tag → Scores) → Tag → List Tag
  | [], last => [last]
  | row :: rest, last => last :: trace rest (pick (row last) last)

def valid : List Tag → Prop
  | next :: prev :: rest => legal prev next ∧ valid (prev :: rest)
  | _ => True

theorem legal_trace (rows : List (Tag → Scores)) (last : Tag) :
    valid (trace rows last) := by
  induction rows generalizing last with
  | nil => trivial
  | cons row rest ih =>
    have h := ih (pick (row last) last)
    cases rest <;> exact ⟨predecessor _ _, h⟩

-- At most 31 emissions and one transition per token, all signed bytes.
theorem signed_safe (n : Nat) (h : n ≤ 16384) (s : Int)
    (lo : -1000000000 - 4096 * (n : Int) ≤ s)
    (hi : s ≤ 4096 * (n : Int)) : -2147483648 ≤ s ∧ s ≤ 2147483647 := by omega

theorem weight_offset (tag index : Nat) (ht : tag < 3) (hi : index < 32771) :
    tag * 32771 + index < 98313 := by omega

end Hami.Sequence83

namespace Hami.Sequence83
open Tag

-- Low bit selects whether O is forbidden, then B>O, I>B and I>O.
def entry (skip bo ib io : Bool) : Tag :=
  if skip || bo then (if ib then inside else beginTag)
  else if io then inside else outside

def table : List Nat :=
  (List.range 16).map fun n =>
    rank (entry (n.testBit 0) (n.testBit 1) (n.testBit 2) (n.testBit 3))

def index (skip bo ib io : Bool) : Nat :=
  skip.toNat + 2 * bo.toNat + 4 * ib.toNat + 8 * io.toNat

theorem table_correct (skip bo ib io : Bool) :
    table[index skip bo ib io]? = some (rank (entry skip bo ib io)) := by
  cases skip <;> cases bo <;> cases ib <;> cases io <;> decide

theorem compiled (s : Scores) (t : Tag) :
    table[index (decide (t = inside)) (decide (s.b > s.o))
      (decide (s.i > s.b)) (decide (s.i > s.o))]? = some (rank (pick s t)) := by
  rw [table_correct]
  cases t <;> simp [entry,pick]

end Hami.Sequence83
