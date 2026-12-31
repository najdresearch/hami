import Hami
import Std.Data.HashMap.Lemmas

namespace Hami.Machine

-- A sparse, acyclic automaton over feature IDs. Each (kind,value) prefix
-- reaches a state with left-labelled edges and packed right/guard terminals.
abbrev Edge := Nat × Nat
abbrev State := List Edge
abbrev Table := Std.HashMap (String × Nat) State

def pack (right : Nat) (guarded : Bool) : Nat :=
  2 * right + if guarded then 1 else 0

def edge (r : Rule) : Edge := (r.left, pack r.right r.contextual)

def step (t : Table) (k : String) (v : Nat) : State :=
  (t[(k,v)]?).getD []

-- Duplicate edges have identical continuation languages.
def merge (e : Edge) (s : State) : State :=
  if e ∈ s then s else e :: s

def build : List Rule → Table
  | [] => ∅
  | r :: rs =>
    let t := build rs
    t.insert (r.kind,r.value) (merge (edge r) (step t r.kind r.value))

theorem member_merge (e x : Edge) (s : State) :
    x ∈ merge e s ↔ x = e ∨ x ∈ s := by
  unfold merge
  split
  · exact ⟨Or.inr, fun h => h.elim (by rintro rfl; assumption) id⟩
  · simp

theorem paths (rs : List Rule) (k : String) (v : Nat) (e : Edge) :
    e ∈ step (build rs) k v ↔
      ∃ r ∈ rs, r.kind = k ∧ r.value = v ∧ e = edge r := by
  induction rs with
  | nil => simp [step,build]
  | cons r rs ih =>
    simp only [build, step, Std.HashMap.getElem?_insert, beq_iff_eq, Prod.mk.injEq]
    by_cases h : r.kind = k ∧ r.value = v
    · obtain ⟨rfl,rfl⟩ := h
      simp only [and_self, if_true, Option.getD_some]
      rw [member_merge]
      unfold step at ih
      simp [ih]
    · simp only [if_neg h]
      unfold step at ih
      rw [ih]
      constructor
      · rintro ⟨x,hx,hp⟩
        exact ⟨x,List.mem_cons_of_mem _ hx,hp⟩
      · rintro ⟨x,hx,hk,hv,he⟩
        rcases List.mem_cons.mp hx with rfl | hx
        · exact (h ⟨hk,hv⟩).elim
        · exact ⟨x,hx,hk,hv,he⟩

def terminal (c : Candidate) (e : Edge) : Bool :=
  c.facts.contains e.1 && c.facts.contains (e.2 / 2) &&
    (e.2 % 2 == 0 || !contextVeto c)

theorem unpack (c : Candidate) (r : Rule) :
    terminal c (edge r) =
      (c.facts.contains r.left && c.facts.contains r.right &&
       (!r.contextual || !contextVeto c)) := by
  cases h : r.contextual <;>
    simp [terminal,edge,pack,h,show (2*r.right+1)/2 = r.right by omega,
      show (2*r.right+1)%2 = 1 by omega]

def accepts (t : Table) (c : Candidate) : Bool :=
  c.facts.any fun v => (step t c.kind v).any (terminal c)

theorem accepts_correct (rs : List Rule) (c : Candidate) :
    accepts (build rs) c = rs.any (fires c) := by
  rw [Bool.eq_iff_iff]
  simp only [accepts,List.any_eq_true,paths]
  constructor
  · rintro ⟨v,hv,e,⟨r,hr,hk,hval,rfl⟩,he⟩
    rw [unpack] at he
    exact ⟨r,hr,by simp [fires,hk,hval,hv,Bool.and_eq_true] at *; exact he⟩
  · rintro ⟨r,hr,h⟩
    simp only [fires,Bool.and_eq_true,List.contains_iff_mem,beq_iff_eq] at h
    exact ⟨r.value,h.1.1.1.1,edge r,⟨r,hr,h.1.2,rfl,rfl⟩,
      by rw [unpack]; simp only [Bool.and_eq_true,List.contains_iff_mem]; exact ⟨⟨h.1.1.1.2,h.1.1.2⟩,h.2⟩⟩

def run (t : Table) (c : Candidate) : Option Span :=
  if c.start < c.stop ∧ c.stop ≤ c.size then
    if veto c then some (c.start,c.stop,c.kind)
    else if c.stop - c.start ≤ 80 ∧ accepts t c then none
    else if c.kind = "PERSON" ∧ c.start < c.cut ∧ c.cut < c.stop ∧
        (c.stop - c.cut = 8 ∨ c.stop - c.cut = 9) ∧
        accepts t { c with kind := "PERSON_PREFIX" } then
      some (c.cut,c.stop,if c.stop - c.cut = 8 then "ADDRESS" else "ID")
    else some (c.start,c.stop,c.kind)
  else none

theorem run_correct (rs : List Rule) (c : Candidate) :
    run (build rs) c = decideSpan (fun _ => rs) c := by
  simp only [run,accepts_correct,decideSpan]

end Hami.Machine

namespace Hami.Machine

-- Explicit transitions for one input feature triple. Missing paths reject.
-- Stage one is step t kind value. Stage two retains matching right terminals.
def advance (s : State) (left : Nat) : List Nat :=
  (s.filter (fun e => e.1 == left)).map Prod.snd

def finish (codes : List Nat) (right : Nat) (blocked : Bool) : Bool :=
  codes.any (fun d => d / 2 == right && (d % 2 == 0 || !blocked))

def walk (t : Table) (c : Candidate) : Bool :=
  c.facts.any fun value =>
    c.facts.any fun left =>
      c.facts.any fun right =>
        finish (advance (step t c.kind value) left) right (contextVeto c)

-- Fuse the last two transitions to avoid constructing intermediate states
-- and enumerating the Cartesian product of a candidate's active facts.
theorem fusion (t : Table) (c : Candidate) : walk t c = accepts t c := by
  rw [Bool.eq_iff_iff]
  simp only [walk,finish,advance,accepts,List.any_eq_true,List.mem_map,
    List.mem_filter,beq_iff_eq,Bool.and_eq_true,terminal,List.contains_iff_mem]
  constructor
  · rintro ⟨v,hv,l,hl,r,hr,d,⟨e,⟨he,rfl⟩,rfl⟩,rfl,hg⟩
    exact ⟨v,hv,e,he,⟨hl,hr⟩,hg⟩
  · rintro ⟨v,hv,e,he,⟨hl,hr⟩,hg⟩
    exact ⟨v,hv,e.1,hl,e.2/2,hr,e.2,⟨e,⟨he,rfl⟩,rfl⟩,rfl,hg⟩

end Hami.Machine

namespace Hami.Machine

theorem unique_edges (rs : List Rule) (k : String) (v : Nat) :
    (step (build rs) k v).Nodup := by
  induction rs with
  | nil => simp [step, build]
  | cons r rs ih =>
    simp only [build, step, Std.HashMap.getElem?_insert, beq_iff_eq, Prod.mk.injEq]
    by_cases h : r.kind = k ∧ r.value = v
    · obtain ⟨rfl,rfl⟩ := h
      simp only [and_self, if_true, Option.getD_some]
      unfold step at ih
      unfold merge
      split
      · exact ih
      · exact List.nodup_cons.mpr ⟨by assumption, ih⟩
    · simp only [if_neg h]
      exact ih

end Hami.Machine

namespace Hami.Machine

def recover (k : String) (v : Nat) (e : Edge) : Rule :=
  ⟨k,e.1,v,e.2 / 2,e.2 % 2 == 1⟩

theorem pack_roundtrip (r : Rule) :
    recover r.kind r.value (edge r) = r := by
  cases r with
  | mk k l v d g =>
    cases g <;> simp [recover,edge,pack, show (2*d+1)/2 = d by omega,
      show (2*d+1)%2 = 1 by omega]

-- Lossless as a set. Rule priority and duplicate multiplicities have no
-- semantic role in the existential exclusion program.
theorem lossless (rs : List Rule) (r : Rule) :
    edge r ∈ step (build rs) r.kind r.value ↔ r ∈ rs := by
  rw [paths]
  constructor
  · rintro ⟨s,hs,hk,hv,he⟩
    have eq : s = r := by
      calc
        s = recover s.kind s.value (edge s) := (pack_roundtrip s).symm
        _ = recover r.kind r.value (edge r) := by rw [hk,hv,he]
        _ = r := pack_roundtrip r
    exact eq ▸ hs
  · exact fun h => ⟨r,h,rfl,rfl,rfl⟩

end Hami.Machine
