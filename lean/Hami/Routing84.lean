import Std
namespace Hami.Routing84

structure Node where
  op : Nat
  x : Nat
  y : Nat
  deriving Inhabited

-- Ignore zero-width predicates conservatively. A failed assertion may
-- reject a candidate but cannot supply a different first character.
def next (n : Node) : List Nat :=
  if n.op ≤ 1 then [] else if n.op = 2 then [n.x,n.y] else [n.x]

inductive Reach (g : Nat → Node) (start : Nat) : Nat → Prop
  | root : Reach g start start
  | follow {i j} : Reach g start i → j ∈ next (g i) → Reach g start j

def closed (g : Nat → Node) (r : List Nat) : Bool :=
  r.all fun i => (next (g i)).all fun j => r.contains j

def acceptsFirst (g : Nat → Node) (test : Nat → Bool) (i : Nat) : Bool :=
  (g i).op == 0 || ((g i).op == 1 && test (g i).y)

theorem complete {g : Nat → Node} {start i : Nat} {r : List Nat}
    (root : start ∈ r) (ok : closed g r = true) (h : Reach g start i) : i ∈ r := by
  induction h with
  | root => exact root
  | follow _ edge ih =>
    simp [closed] at ok
    exact ok _ ih _ edge

def heads (g : Nat → Node) (r : List Nat) :=
  r.filterMap fun i => if (g i).op == 1 then some (g i).y else none

def nullable (g : Nat → Node) (r : List Nat) :=
  r.any fun i => (g i).op == 0

theorem no_false_rejection {g : Nat → Node} {start i : Nat} {r : List Nat}
    (root : start ∈ r) (ok : closed g r = true) (h : Reach g start i)
    (test : Nat → Bool) (hit : acceptsFirst g test i = true) :
    nullable g r || (heads g r).any test := by
  have mem := complete root ok h
  simp [acceptsFirst] at hit
  simp only [Bool.or_eq_true, nullable, List.any_eq_true]
  rcases hit with a | ⟨a,b⟩
  · exact Or.inl ⟨i,mem,by simp [a]⟩
  · exact Or.inr ⟨(g i).y,List.mem_filterMap.mpr ⟨i,mem,by simp [a]⟩,b⟩

-- Language semantics with arbitrary zero-width guards, including lookarounds.
-- Tags and branch order affect the selected capture but never consume input.
inductive Accept (g : Nat → Node) (guard : Nat → List α → Prop)
    (predicate : Nat → α → Bool) : Nat → List α → Prop
  | stop {i xs} : (g i).op = 0 → Accept g guard predicate i xs
  | consume {i c cs} : (g i).op = 1 → predicate (g i).y c = true →
      Accept g guard predicate (g i).x cs → Accept g guard predicate i (c :: cs)
  | silent {i j xs} : j ∈ next (g i) → guard i xs →
      Accept g guard predicate j xs → Accept g guard predicate i xs

def route (g : Nat → Node) (r : List Nat) (predicate : Nat → α → Bool) (xs : List α) :=
  nullable g r || (heads g r).any (fun cls => xs.head?.any (predicate cls))

theorem prune_iff {g : Nat → Node} {start : Nat} {r : List Nat}
    (root : start ∈ r) (ok : closed g r = true)
    (guard : Nat → List α → Prop) (predicate : Nat → α → Bool) (xs : List α) :
    Accept g guard predicate start xs ↔
    route g r predicate xs = true ∧ Accept g guard predicate start xs := by
  refine ⟨fun h => ⟨?_,h⟩,fun h => h.2⟩
  have aux : ∀ i ys, Accept g guard predicate i ys → Reach g start i →
      route g r predicate ys = true := by
    intro i ys a
    induction a with
    | stop op =>
      intro h
      unfold route
      apply no_false_rejection root ok h
      simp [acceptsFirst, op]
    | consume op hit _ _ =>
      intro h
      unfold route
      apply no_false_rejection root ok h
      simp [acceptsFirst, op, hit]
    | silent edge _ _ ih =>
      intro h
      exact ih (.follow h edge)
  exact aux start xs h .root

-- If an ordered branch has identical targets, only the first is needed.
theorem duplicate_split {α : Type} (a : Option α) : a.orElse (fun _ => a) = a := by
  cases a <;> rfl

end Hami.Routing84
