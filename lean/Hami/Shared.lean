import Std

namespace Hami.Shared

-- One step may erase or expand a scalar on the normalized channel.
variable {A B C X Y : Type}
def step (glyph : A → X → A) (raw : B → X → B) (norm : X → List Y)
    (field : C → Y → C) (s : A × B × C) (x : X) : A × B × C :=
  (glyph s.1 x, raw s.2.1 x, (norm x).foldl field s.2.2)

theorem fusion (glyph : A → X → A) (raw : B → X → B) (norm : X → List Y)
    (field : C → Y → C) (xs : List X) (s : A × B × C) :
    xs.foldl (step glyph raw norm field) s =
    (xs.foldl glyph s.1, xs.foldl raw s.2.1, (xs.flatMap norm).foldl field s.2.2) := by
  induction xs generalizing s with
  | nil => rfl
  | cons x xs ih => simp [ih, step, List.foldl_append]

-- An edited suffix can be reindexed without touching any earlier positions.
def repair (p : Nat) (old fresh : Nat → Bool) (i : Nat) :=
  if i < p then old i else fresh i

theorem repair_exact (p : Nat) (old fresh : Nat → Bool)
    (same : ∀ i, i < p → old i = fresh i) : repair p old fresh = fresh := by
  funext i
  unfold repair
  split
  · exact same i (by assumption)
  · rfl

-- Every fragment of length one through eight fits in the block that owns its start.
theorem window (i len : Nat) (h : len ≤ 8) :
    57 * (i / 57) ≤ i ∧ i + len ≤ 57 * (i / 57) + 64 := by omega

def joinForm (k : Nat) : Nat :=
  1 + (if k % 4 = 3 then 1 else 0) + (if k / 4 = 3 then 2 else 0)

theorem join_exact (a b c d : Bool) :
    joinForm (a.toNat + 2*b.toNat + 4*c.toNat + 8*d.toNat) =
    1 + (a && b).toNat + 2*(c && d).toNat := by
  cases a <;> cases b <;> cases c <;> cases d <;> decide

-- Each deeper predicate intersects its own positions with the shifted
-- suffix mask. Once empty, every continuation remains empty.
def extendMask (suffix test : UInt64) : UInt64 := test &&& (suffix >>> 1)
theorem prune (tests : List UInt64) : tests.foldl extendMask 0 = 0 := by
  induction tests with
  | nil => rfl
  | cons x xs ih =>
    have h : extendMask 0 x = 0 := by unfold extendMask; bv_decide
    simp [h, ih]

-- A matched rule either consumed the adjacent glyph or skipped it.
theorem neighbor (skip accepts union : A → Prop) (adjacent : A)
    (included : ∀ g, accepts g → union g)
    (matchStep : skip adjacent ∨ accepts adjacent) :
    skip adjacent ∨ union adjacent :=
  matchStep.imp_right (included adjacent)

theorem update_exact (old : Nat → A) (atIndex : Nat) (replacement : A) (member : A → Bool) :
    (fun i => member (if i = atIndex then replacement else old i)) =
    (fun i => if i = atIndex then member replacement else member (old i)) := by
  funext i
  split <;> rfl

-- The two adjacent-word guards are exactly the corresponding halves
-- of a 128-bit shift, including bit 63/0 at the block boundary.
theorem guard_left (prev here : BitVec 64) :
    ((here <<< 1) ||| (prev >>> 63)) =
      (((here ++ prev) <<< 1).extractLsb' 64 64) := by
  ext i hi
  simp
  rw [BitVec.getLsbD_append]
  by_cases z : i = 0
  · subst i; simp
  · simp [z, show 64+i < 128 by omega, show ¬ 64+i-1 < 64 by omega,
      show 64+i-1-64=i-1 by omega, BitVec.getLsbD_ge prev _ (show 64 ≤ 63+i by omega)]
    rfl

theorem guard_right (here next : BitVec 64) :
    ((here >>> 1) ||| (next <<< 63)) =
      (((next ++ here) >>> 1).extractLsb' 0 64) := by
  ext i hi
  simp
  rw [BitVec.getLsbD_append]
  by_cases z : i < 63
  · simp [z, show 1+i < 64 by omega]
  · have e : i = 63 := by omega
    subst i
    simp

-- Filtering positions cannot change the first successful position,
-- in either traversal order, when the guard is a necessary condition.
theorem candidates (positions : List Nat) (gate hit : Nat → Bool)
    (necessary : ∀ i, hit i = true → gate i = true) :
    (positions.filter gate).find? hit = positions.find? hit := by
  induction positions with
  | nil => rfl
  | cons i rest ih =>
    cases h : hit i with
    | true => simp [List.find?, h, necessary i h]
    | false => cases g : gate i <;> simp [List.find?, g, h, ih]

end Hami.Shared
