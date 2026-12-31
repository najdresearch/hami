import Std

namespace Hami.Tagged

-- A transition may fail, advance, set a tag or return ordered greedy endpoints.
-- The continuation receives a separate value for every alternative.
structure Registers where
  cursor : Nat
  opening : Nat
  closing : Nat
  deriving DecidableEq

def mark (opening : Bool) (s : Registers) : Registers :=
  if opening then {s with opening := s.cursor} else {s with closing := s.cursor}

theorem capture (s : Registers) (width : Nat) :
    let saved := mark true s
    let result := mark false {saved with cursor := s.cursor + width}
    result.opening = s.cursor ∧ result.closing = s.cursor + width := by
  simp [mark]

inductive Regex (A : Type) where
  | atom (transition : A → List A)
  | choice (left right : Regex A)
  | seq (left right : Regex A)

inductive Program (A : Type) where
  | accept
  | step (transition : A → List A) (next : Program A)
  | fork (first second : Program A)

variable {A : Type}

def semantics : Regex A → A → List A
  | .atom t, s => t s
  | .choice l r, s => semantics l s ++ semantics r s
  | .seq l r, s => (semantics l s).flatMap (semantics r)

def run : Program A → A → List A
  | .accept, s => [s]
  | .step t k, s => (t s).flatMap (run k)
  | .fork l r, s => run l s ++ run r s

def compile : Regex A → Program A → Program A
  | .atom t, k => .step t k
  | .choice l r, k => .fork (compile l k) (compile r k)
  | .seq l r, k => compile l (compile r k)

theorem compile_correct (r : Regex A) (k : Program A) (s : A) :
    run (compile r k) s = (semantics r s).flatMap (run k) := by
  induction r generalizing k s with
  | atom => rfl
  | choice l r hl hr => simp [compile, run, semantics, hl, hr, List.flatMap_append]
  | seq l r hl hr =>
    simp only [compile, semantics, hl, List.flatMap_assoc]
    exact congrArg (fun f => (semantics l s).flatMap f) (funext (hr k))

theorem first_capture (r : Regex Registers) (s : Registers) :
    (run (compile r .accept) s).head? = (semantics r s).head? := by
  rw [compile_correct]
  have h : run (.accept : Program Registers) = fun x => [x] := by rfl
  simp [h]

-- A negative assertion succeeds precisely on failure and leaves tags unchanged.
def assertion (negative hit : Bool) : Bool := if negative then !hit else hit
def decision (key : Nat) : Nat := (assertion (key >= 2) (key % 2 == 1)).toNat
theorem assertion_table (negative hit : Bool) :
    decision (2*negative.toNat + hit.toNat) = (assertion negative hit).toNat := by
  cases negative <;> cases hit <;> decide

theorem action_word (seq lookup : Nat) (h : lookup < 512) (k : seq < 128) :
    let packed := 512 * seq + lookup
    packed < 65536 ∧ packed / 512 = seq ∧ packed % 512 = lookup := by
  dsimp
  omega

theorem dictionary (encode : A → Nat) (decode : Nat → A) (xs : List A)
    (valid : ∀ x ∈ xs, decode (encode x) = x) :
    (xs.map encode).map decode = xs := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp [valid x (by simp), ih (fun y hy => valid y (by simp [hy]))]
end Hami.Tagged

namespace Hami.Tagged
-- A finite audit of every path through the actual serialized graph.
inductive Phase where
  | before | opened | consumed | closed | invalid
  deriving BEq, DecidableEq, Repr

inductive Event where
  | opening | closing | consume

def advance (s : Phase) (e : Event) : Phase :=
  match s, e with
  | .before, .opening => .opened
  | .consumed, .closing => .closed
  | .opened, .consume => .consumed
  | x, .consume => x
  | _, _ => .invalid

theorem repeat_consume (p : Phase) :
    advance (advance p .consume) .consume = advance p .consume := by
  cases p <;> rfl

theorem valid_trace (xs : List Event) (s : Phase)
    (h : xs.foldl advance s = .closed) :
    s ≠ .invalid ∧ (s = .before → Event.opening ∈ xs) ∧
    (s = .opened → Event.consume ∈ xs) ∧ (s ≠ .closed → Event.closing ∈ xs) := by
  induction xs generalizing s with
  | nil => simp at h; subst s; simp
  | cons x xs ih =>
    have tail := ih (advance s x) h
    cases x <;> cases s <;> simp_all [advance]

-- An endpoint set is computed for each of the five possible incoming
-- phases. A shared call composes two summaries instead of expanding paths.
abbrev Summary := Array (List Phase)
def phases := #[Phase.before, .opened, .consumed, .closed, .invalid]
def lookup (x : Summary) (p : Phase) := x[(match p with | .before => 0 | .opened => 1 | .consumed => 2 | .closed => 3 | .invalid => 4 : Nat)]!
def compose (x y : Summary) : Summary :=
  phases.map fun p => ((lookup x p).flatMap (lookup y))

theorem compose_paths (x y : Summary) (p q : Phase) :
    q ∈ lookup (compose x y) p ↔ ∃ m ∈ lookup x p, q ∈ lookup y m := by
  have eq : lookup (compose x y) p = ((lookup x p).flatMap (lookup y)) := by
    cases p <;> rfl
  rw [eq, List.mem_flatMap]
end Hami.Tagged

namespace Hami.Tagged

-- The same statement applies to the reversed left context. A context
-- with no skipped symbols admits ordinary consecutive indexing.
def consume (skip : Nat → Bool) : List Nat → List (Nat → Bool) → Bool
  | _, [] => true
  | [], _ :: _ => false
  | x :: xs, t :: ts =>
    if skip x then consume skip xs (t :: ts) else t x && consume skip xs ts

def contiguous : List Nat → List (Nat → Bool) → Bool
  | _, [] => true
  | [], _ :: _ => false
  | x :: xs, t :: ts => t x && contiguous xs ts

theorem contiguous_exact (skip : Nat → Bool) (xs : List Nat) (tests : List (Nat → Bool))
    (noneSkipped : ∀ x ∈ xs, skip x = false) :
    consume skip xs tests = contiguous xs tests := by
  induction xs generalizing tests with
  | nil => cases tests <;> rfl
  | cons x xs ih =>
    cases tests with
    | nil => rfl
    | cons t ts =>
      simp [consume, contiguous, noneSkipped x (by simp),
        ih ts (fun v hv => noneSkipped v (by simp [hv]))]

-- The range saved by a greedy scalar repetition recovers precisely the
-- descending endpoints a chain of ordered optional edges would enumerate.
def retry (lo : Nat) : Nat → List Nat
  | 0 => [lo]
  | n+1 => (lo+n+1) :: retry lo n

theorem greedy_endpoints (lo n : Nat) :
    retry lo n = (List.range' lo (n+1)).reverse := by
  induction n with
  | zero => simp [retry, List.range']
  | succ n ih =>
    rw [retry, List.range'_concat, ih]
    simp [Nat.add_assoc]
end Hami.Tagged
