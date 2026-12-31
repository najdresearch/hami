import Std
namespace Safety92

structure Span where
  lo : Nat
  hi : Nat
  deriving DecidableEq

def inside (s : Span) (i : Nat) : Prop := s.lo ≤ i ∧ i < s.hi
def covers (xs : List Span) (i : Nat) := ∃ s ∈ xs, inside s i
def contained (s : Span) (xs : List Span) : Prop :=
  ∀ i, inside s i → covers xs i

-- The neural model can return arbitrary output. Restore uncovered locked spans.
def repair (locked proposed : List Span) (ok : Span → Bool) :=
  proposed ++ locked.filter (fun s => !(ok s))

theorem protected_coverage (locked proposed : List Span) (ok : Span → Bool)
    (check : ∀ s ∈ locked, ok s = true → contained s proposed)
    (s : Span) (h : s ∈ locked) : contained s (repair locked proposed ok) := by
  intro i hi
  cases q : ok s with
  | false => exact ⟨s, by simp [repair,h,q], hi⟩
  | true =>
    obtain ⟨v,hv,iv⟩ := check s h q i hi
    exact ⟨v, List.mem_append_left _ hv, iv⟩

-- Ordered overlapping intervals can be replaced exactly by their hull.
theorem union_exact (a b : Span) (ord : a.lo ≤ b.lo) (overlap : b.lo ≤ a.hi) (i : Nat) :
    inside ⟨a.lo,max a.hi b.hi⟩ i ↔ inside a i ∨ inside b i := by
  simp [inside]
  omega

theorem suffix_offset (a b n base : Nat) (h : a < b) (e : b ≤ n) :
    base+a < base+b ∧ base+b ≤ base+n := by omega

-- Integer accumulator certificates. Export constrains both biases to ±1,000,000.
theorem hidden_bound (s : Int) (lo : -320*127*127 ≤ s) (hi : s ≤ 320*127*127)
    (b : Int) (l : -1000000 ≤ b) (u : b ≤ 1000000) :
    -2147483648 ≤ s+b ∧ s+b ≤ 2147483647 ∧ max 0 (s+b) ≤ 6161280 := by omega

theorem output_bound (s b : Int) (lo : -48*6161280*127 ≤ s) (hi : s ≤ 48*6161280*127)
    (l : -1000000 ≤ b) (u : b ≤ 1000000) :
    -40000000000 ≤ s+b ∧ s+b ≤ 40000000000 := by omega

theorem sum_bound (xs : List Int) (limit : Int) (ok : ∀ x ∈ xs, -limit ≤ x ∧ x ≤ limit) :
    -(xs.length*limit) ≤ xs.sum ∧ xs.sum ≤ xs.length*limit := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    have hx := ok x (by simp)
    have tail := ih (fun y hy => ok y (by simp [hy]))
    simp only [List.sum_cons, List.length_cons, Int.natCast_add, Int.natCast_one,
      Int.add_mul, Int.one_mul]
    omega

def separated (seen : String → Bool) (fresh : List String) :=
  fresh.all (fun id => !(seen id))

theorem disjoint (seen : String → Bool) (fresh : List String)
    (ok : separated seen fresh = true) (id : String) (member : id ∈ fresh) :
    seen id = false := by
  simp [separated] at ok
  exact ok id member

def leaks (required : List Nat) (mask : Nat → Bool) := required.any (fun i => !(mask i))
theorem no_leak_iff (required : List Nat) (mask : Nat → Bool) :
    leaks required mask = false ↔ ∀ i ∈ required, mask i = true := by
  simp [leaks]

theorem restore {α : Type} (encode decode : α → α)
    (inverse : ∀ x, decode (encode x) = x) (message : List α) :
    (message.map encode).map decode = message := by
  induction message with
  | nil => rfl
  | cons x xs ih => simp [inverse,ih]
end Safety92

namespace Safety92
-- The fold keeps the last merged span at the head of a reversed accumulator.
def insertSpan (s : Span) : List Span → List Span
  | [] => [s]
  | h :: rest =>
    if h.lo ≤ s.lo ∧ s.lo < h.hi then ⟨h.lo,max h.hi s.hi⟩ :: rest
    else s :: h :: rest

theorem cons_cover (x : Span) (xs : List Span) (i : Nat) :
    covers (x :: xs) i ↔ inside x i ∨ covers xs i := by
  simp [covers]

theorem insert_exact (x : Span) (xs : List Span) (i : Nat) :
    covers (insertSpan x xs) i ↔ inside x i ∨ covers xs i := by
  cases xs with
  | nil => exact cons_cover x [] i
  | cons h rest =>
    simp only [insertSpan]
    split
    · rename_i hyp
      rw [cons_cover,union_exact h x hyp.1 (Nat.le_of_lt hyp.2),cons_cover]
      simp only [or_assoc,or_left_comm,or_comm]
    · exact cons_cover _ _ _

theorem merge_exact (xs acc : List Span) (i : Nat) :
    covers (xs.foldl (fun a x => insertSpan x a) acc) i ↔ covers xs i ∨ covers acc i := by
  induction xs generalizing acc with
  | nil => simp [covers]
  | cons h xs ih =>
    rw [List.foldl_cons,ih,insert_exact,cons_cover]
    simp only [or_assoc,or_left_comm,or_comm]

theorem resolution_safe (locked proposed : List Span) (ok : Span → Bool)
    (check : ∀ s ∈ locked, ok s = true → contained s proposed)
    (s : Span) (h : s ∈ locked) :
    contained s ((repair locked proposed ok).foldl (fun a x => insertSpan x a) []) := by
  intro i hi
  exact (merge_exact _ _ _).mpr (Or.inl (protected_coverage locked proposed ok check s h i hi))

-- Any finite contiguous run of token spans has valid endpoints after decoding.
theorem decode_bounds (a b c d n : Nat) (first : a < b) (ordered : b ≤ c)
    (last : c < d) (bound : d ≤ n) : a < d ∧ d ≤ n := by omega

-- Hash-group splitting supplies the predicate. This says nothing about unobserved semantics.
theorem group_disjoint (group : String → Nat) (cut : Nat) (x y : String)
    (train : group x < cut) (test : cut ≤ group y) : group x ≠ group y := by omega
end Safety92
