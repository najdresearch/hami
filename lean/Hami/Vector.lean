import Hami.Shared

namespace Hami.Vector

-- The adjacent halves share the same inner carry. The two outer words
-- are zero padded at the document edges.
def left (p a b : BitVec 64) :=
  (((b <<< 1) ||| (a >>> 63)) ++ ((a <<< 1) ||| (p >>> 63)))
def right (a b n : BitVec 64) :=
  (((b >>> 1) ||| (n <<< 63)) ++ ((a >>> 1) ||| (b <<< 63)))

theorem left_pair (p a b : BitVec 64) :
    left p a b = (((b ++ a) <<< 1).extractLsb' 64 64 ++
      ((a ++ p) <<< 1).extractLsb' 64 64) := by
  simp only [left, Shared.guard_left]

theorem right_pair (a b n : BitVec 64) :
    right a b n = (((n ++ b) >>> 1).extractLsb' 0 64 ++
      ((b ++ a) >>> 1).extractLsb' 0 64) := by
  simp only [right, Shared.guard_right]

def sense (neg : Bool) (mask : BitVec 128) := if neg then ~~~mask else mask

theorem eligibility (s l r : BitVec 128) (nl nr : Bool) (i : Nat) (hi : i < 128) :
    (s &&& sense nl l &&& sense nr r).getLsbD i =
      (s.getLsbD i && (l.getLsbD i ^^ nl) && (r.getLsbD i ^^ nr)) := by
  cases nl <;> cases nr <;> simp [sense,hi]

theorem alternative (s l r : BitVec 128) (i : Nat) :
    (s &&& (l ||| r)).getLsbD i =
      (s.getLsbD i && (l.getLsbD i || r.getLsbD i)) := by simp

-- A context-free single substitution reads only the glyph it changes.
-- A snapshot batch and an ordered traversal agree on distinct positions.
variable {α : Type}
def scatter (f : Nat → α) (g : Nat → α) (i : Nat) : Nat → α :=
  fun j => if j = i then f i else g j

def serial (replace : α → α) (g : Nat → α) (i : Nat) :=
  scatter (replace ∘ g) g i

theorem batch (replace : α → α) (original : Nat → α)
    (xs : List Nat) (distinct : xs.Nodup) (current : Nat → α)
    (fresh : ∀ i ∈ xs, current i = original i) :
    xs.foldl (serial replace) current =
    xs.foldl (scatter (replace ∘ original)) current := by
  induction xs generalizing current with
  | nil => rfl
  | cons i xs ih =>
    obtain ⟨absent,rest⟩ := List.nodup_cons.mp distinct
    have h : serial replace current i = scatter (replace ∘ original) current i := by
      funext j
      simp [serial,scatter,fresh i (by simp)]
    simp only [List.foldl_cons,h]
    apply ih rest
    intro j hj
    have ne : j ≠ i := by rintro rfl; exact absent hj
    simp [scatter,ne,fresh j (by simp [hj])]

-- Recompute selection from the new state after each edit. In particular
-- the theorem never assumes that later matches survive a substitution.
variable {σ : Type}
def execute (order : σ → List Nat) (hit : σ → Nat → Bool)
    (edit : σ → Nat → σ) : Nat → σ → σ
  | 0, s => s
  | fuel+1, s => match (order s).find? (hit s) with
    | none => s
    | some i => execute order hit edit fuel (edit s i)

theorem restart (order : σ → List Nat) (hit gate : σ → Nat → Bool)
    (edit : σ → Nat → σ)
    (needed : ∀ s i, hit s i = true → gate s i = true) (fuel : Nat) (s : σ) :
    execute (fun a => (order a).filter (gate a)) hit edit fuel s =
      execute order hit edit fuel s := by
  induction fuel generalizing s with
  | zero => rfl
  | succ n ih =>
    rw [execute,execute,Shared.candidates _ _ _ (needed s)]
    split <;> simp [ih]

-- Each bit denotes one position. Filtering a vector never duplicates a
-- position, so the snapshot proof applies directly to a selected block.
theorem masked_batch (replace : α → α) (original : Nat → α)
    (mask : BitVec 128) (base : Nat) :
    let positions := ((List.range 128).filter mask.getLsbD).map (base + ·)
    positions.foldl (serial replace) original =
      positions.foldl (scatter (replace ∘ original)) original := by
  intro positions
  apply batch
  · unfold positions List.Nodup
    rw [List.pairwise_map]
    simpa [List.Nodup] using (List.nodup_range (n := 128)).filter mask.getLsbD
  · intro _ _; rfl

-- Effective rules either change the state or change the usual cursor step.
-- A leading matched rule with neither effect hides all remaining alternatives.
def changes {ρ : Type} (accepts effective : ρ → Bool) (rules : List ρ) : Bool :=
  match rules.find? accepts with
  | some r => effective r
  | none => false

theorem blocker {ρ : Type} (accepts effective : ρ → Bool) (r : ρ) (tail : List ρ)
    (hit : accepts r = true) (unitStep : effective r = false) :
    changes accepts effective (r :: tail) = false := by
  simp [changes,List.find?,hit,unitStep]

theorem required {ρ : Type} (accepts effective : ρ → Bool) (gate : Bool)
    (rules : List ρ) (needed : ∀ r ∈ rules, accepts r = true → effective r = true → gate = true)
    (effect : changes accepts effective rules = true) : gate = true := by
  unfold changes at effect
  cases h : rules.find? accepts with
  | none => simp [h] at effect
  | some r =>
    apply needed r (List.mem_of_find?_eq_some h) (List.find?_some h)
    simpa [h] using effect

end Hami.Vector
