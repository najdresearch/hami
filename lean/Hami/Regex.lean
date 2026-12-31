import Std

namespace Hami.Regex

-- Character tests consume one code point. Assertions inspect the current
-- position without consuming. The environment supplies both predicates.
structure Env where
  charAt : Nat → Nat → Prop
  testAt : Nat → Nat → Prop

inductive RE where
  | eps
  | atom (id : Nat)
  | test (id : Nat)
  | seq (x y : RE)
  | alt (x y : RE)
  | starChar (id : Nat)

inductive NFA where
  | accept
  | read (id : Nat) (next : NFA)
  | check (id : Nat) (next : NFA)
  | fork (x y : NFA)
  | loop (id : Nat) (exitState : NFA)
  deriving DecidableEq

def compile : RE → NFA → NFA
  | .eps, k => k
  | .atom symbol, k => .read symbol k
  | .test symbol, k => .check symbol k
  | .seq x y, k => compile x (compile y k)
  | .alt x y, k => .fork (compile x k) (compile y k)
  | .starChar symbol, k => .loop symbol k

def denotes (env : Env) : RE → Nat → Nat → Prop
  | .eps, i, j => i = j
  | .atom symbol, i, j => env.charAt symbol i ∧ i+1 = j
  | .test symbol, i, j => env.testAt symbol i ∧ i = j
  | .seq x y, i, j => ∃ m, denotes env x i m ∧ denotes env y m j
  | .alt x y, i, j => denotes env x i j ∨ denotes env y i j
  | .starChar symbol, i, j => i ≤ j ∧ ∀ p, i ≤ p → p < j → env.charAt symbol p

inductive Path (env : Env) : NFA → Nat → Nat → Prop where
  | done : Path env .accept i i
  | read : env.charAt symbol i → Path env k (i+1) j → Path env (.read symbol k) i j
  | check : env.testAt symbol i → Path env k i j → Path env (.check symbol k) i j
  | left : Path env x i j → Path env (.fork x y) i j
  | right : Path env y i j → Path env (.fork x y) i j
  | exitLoop : Path env k i j → Path env (.loop symbol k) i j
  | more : env.charAt symbol i → Path env (.loop symbol k) (i+1) j → Path env (.loop symbol k) i j

theorem loop_correct (env : Env) (a : Nat) (k : NFA) (i j : Nat) :
    Path env (.loop a k) i j ↔ ∃ m, denotes env (.starChar a) i m ∧ Path env k m j := by
  constructor
  · intro h
    generalize eq : NFA.loop a k = s at h
    induction h with
    | exitLoop hp => cases eq; exact ⟨_,⟨Nat.le_refl _,by intros; omega⟩,hp⟩
    | @more _ p _ _ ht _ ih =>
      cases eq
      obtain ⟨m,⟨hle,hall⟩,hp⟩ := ih rfl
      refine ⟨m,⟨by omega,?_⟩,hp⟩
      intro q lo hi
      by_cases h : q = p
      · subst q; exact ht
      · exact hall q (by omega) hi
    | _ => cases eq
  · rintro ⟨m,⟨hle,hall⟩,hp⟩
    induction d : m - i generalizing i with
    | zero => have : m = i := by omega
              subst i; exact .exitLoop hp
    | succ n ih =>
      exact .more (hall i (by omega) (by omega))
        (ih (i+1) (by omega) (fun p lo hi => hall p (by omega) hi) (by omega))

theorem compile_correct (env : Env) (r : RE) (k : NFA) (i j : Nat) :
    Path env (compile r k) i j ↔ ∃ m, denotes env r i m ∧ Path env k m j := by
  induction r generalizing i k with
  | eps => simp [compile,denotes]
  | atom =>
    simp [compile,denotes,and_assoc]
    constructor
    · intro h; cases h; exact ⟨by assumption,by assumption⟩
    · exact fun ⟨a,b⟩ => .read a b
  | test =>
    simp [compile,denotes,and_assoc]
    constructor
    · intro h; cases h; exact ⟨by assumption,by assumption⟩
    · exact fun ⟨a,b⟩ => .check a b
  | starChar => exact loop_correct ..
  | seq x y hx hy =>
    simp only [compile,hx,hy,denotes]
    constructor
    · rintro ⟨m,xh,n,yh,p⟩; exact ⟨n,⟨m,xh,yh⟩,p⟩
    · rintro ⟨n,⟨m,xh,yh⟩,p⟩; exact ⟨m,xh,n,yh,p⟩
  | alt x y hx hy =>
    simp only [compile,denotes]
    constructor
    · intro h
      cases h with
      | left p => obtain ⟨m,a,b⟩ := (hx k i).mp p; exact ⟨m,.inl a,b⟩
      | right p => obtain ⟨m,a,b⟩ := (hy k i).mp p; exact ⟨m,.inr a,b⟩
    · rintro ⟨m,a|a,b⟩
      · exact .left ((hx k i).mpr ⟨m,a,b⟩)
      · exact .right ((hy k i).mpr ⟨m,a,b⟩)

theorem accepts_correct (env : Env) (r : RE) (i j : Nat) :
    Path env (compile r .accept) i j ↔ denotes env r i j := by
  rw [compile_correct]
  constructor
  · rintro ⟨m,h,p⟩; cases p; exact h
  · exact fun h => ⟨_,h,.done⟩

end Hami.Regex

namespace Hami.Regex

abbrev Node := Nat × Nat × Nat

-- Reconstruct the graph from backward references. Fail on an unknown opcode,
-- forward edge, or missing continuation. A loop's self edge is implicit.
def decode (nodes : Array Node) : Option (Array NFA) := do
  let mut states := #[]
  for (op,a,b) in nodes do
    let state ← match op with
      | 0 => pure NFA.accept
      | 1 => do pure (.read a (← states[b]?))
      | 2 => do pure (.check a (← states[b]?))
      | 3 => do pure (.fork (← states[a]?) (← states[b]?))
      | 4 => do pure (.loop a (← states[b]?))
      | _ => none
    states := states.push state
  return states

def certified (states : Array NFA) (root : Nat) (r : RE) :=
  decide (states[root]? = some (compile r .accept))

theorem certified_correct (env : Env) (states : Array NFA) (root : Nat) (r : RE)
    (checked : certified states root r = true) (i j : Nat) :
    (∃ n, states[root]? = some n ∧ Path env n i j) ↔ denotes env r i j := by
  have h := of_decide_eq_true checked
  rw [h]
  simp [accepts_correct]

end Hami.Regex

namespace Hami.Regex

-- A mandatory fragment may occur anywhere in a match, including in one
-- arm of an alternative. This is the contract of the field prefilter.
inductive Required : RE → RE → Prop where
  | exactMatch : Required x x
  | left : Required x a → Required (.seq x y) a
  | right : Required y a → Required (.seq x y) a
  | branch : Required x a → Required y b → Required (.alt x y) (.alt a b)

theorem required_hit (env : Env) (h : Required r part)
    (matched : denotes env r i j) : ∃ a b, denotes env part a b := by
  induction h generalizing i j with
  | exactMatch => exact ⟨_, _, matched⟩
  | left _ ih =>
    obtain ⟨_, hx, _⟩ := (denotes.eq_4 ..).mp matched
    exact ih hx
  | right _ ih =>
    obtain ⟨_, _, hy⟩ := (denotes.eq_4 ..).mp matched
    exact ih hy
  | branch _ _ ix iy =>
    rw [denotes] at matched
    rcases matched with hx|hy
    · obtain ⟨a,b,p⟩ := ix hx
      exact ⟨a,b,by rw [denotes]; exact Or.inl p⟩
    · obtain ⟨a,b,p⟩ := iy hy
      exact ⟨a,b,by rw [denotes]; exact Or.inr p⟩

-- Pointwise semantics of the bit-vector evaluator. A read shifts its
-- continuation by one. The native compiler rejects checks and loops.
inductive Straight : NFA → Prop where
  | done : Straight .accept
  | read : Straight k → Straight (.read symbol k)
  | fork : Straight x → Straight y → Straight (.fork x y)

def bit (env : Env) : NFA → Nat → Prop
  | .accept, _ => True
  | .read id k, i => env.charAt id i ∧ bit env k (i+1)
  | .fork x y, i => bit env x i ∨ bit env y i
  | _, _ => False

theorem bit_correct (env : Env) (h : Straight n) (i : Nat) :
    bit env n i ↔ ∃ j, Path env n i j := by
  induction h generalizing i with
  | done => exact ⟨fun _ => ⟨_,.done⟩,fun _ => trivial⟩
  | read _ ih =>
    rw [bit,ih]
    constructor
    · rintro ⟨p,j,q⟩; exact ⟨j,.read p q⟩
    · rintro ⟨j,hp⟩; cases hp with | read p q => exact ⟨p,_,q⟩
  | fork _ _ ix iy =>
    rw [bit,ix,iy]
    constructor
    · rintro (⟨j,p⟩|⟨j,p⟩)
      · exact ⟨j,.left p⟩
      · exact ⟨j,.right p⟩
    · rintro ⟨j,hp⟩
      cases hp with
      | left p => exact .inl ⟨_,p⟩
      | right p => exact .inr ⟨_,p⟩

theorem field_filter (env : Env) (h : Required r part) (matched : denotes env r i j)
    (ok : Straight (compile part .accept)) : ∃ a, bit env (compile part .accept) a := by
  obtain ⟨a,b,p⟩ := required_hit env h matched
  exact ⟨a,(bit_correct env ok a).mpr ⟨b,(accepts_correct env part a b).mpr p⟩⟩
end Hami.Regex
