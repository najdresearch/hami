import Std
namespace Hami.Fields

-- Cap the phone counter at the first length which cannot be accepted.
def phoneStep (n : Nat) := min 16 (n+1)
def phone (n : Nat) := decide (7 ≤ n ∧ n ≤ 15)

theorem phone_update (n : Nat) : phoneStep (min 16 n) = min 16 (n+1) := by
  unfold phoneStep
  omega

theorem phone_correct (n : Nat) : phone (min 16 n) = true ↔ 7 ≤ n ∧ n ≤ 15 := by
  simp only [phone, decide_eq_true_eq]
  omega

-- Consume decimal digits from the right, alternating parity.
def weight (parity d : Nat) :=
  if parity = 0 then d else if d*2 > 9 then d*2-9 else d*2
def checkStep (parity rem d : Nat) := (rem + weight parity d) % 10

def total : List Nat → Nat → Nat
  | [], _ => 0
  | d::ds, p => weight p d + total ds (1-p)
def run : List Nat → Nat → Nat → Nat
  | [], _, r => r % 10
  | d::ds, p, r => run ds (1-p) (checkStep p r d)

theorem checksum_correct (digits : List Nat) (p r : Nat) :
    run digits p r = (r + total digits p) % 10 := by
  induction digits generalizing p r with
  | nil => simp [run,total]
  | cons d ds ih =>
    simp only [run, total, ih, checkStep, ← Nat.add_assoc]
    exact Nat.mod_add_mod _ _ _

def leap (y : Nat) := decide (y%4=0 ∧ (y%100≠0 ∨ y%400=0))
def days (y m : Nat) : Nat :=
  if m=2 then (if leap y then 29 else 28)
  else if m=4 ∨ m=6 ∨ m=9 ∨ m=11 then 30 else 31

theorem calendar_cycle (y m : Nat) : days (y%400) m = days y m := by
  have h : leap (y%400) = leap y := by
    simp [leap, Nat.mod_mod_of_dvd y (by decide : 4 ∣ 400),
      Nat.mod_mod_of_dvd y (by decide : 100 ∣ 400)]
  simp [days,h]
end Hami.Fields

namespace Hami.Fields
def checkEntry (i : Nat) := checkStep (i/100) (i/10%10) (i%10)
def calendarEntry (i : Nat) := days (i/12) (i%12+1)

theorem check_index (p r d : Nat) (hp : p < 2) (hr : r < 10) (hd : d < 10) :
    let i := 100*p+10*r+d
    i < 200 ∧ checkEntry i = checkStep p r d := by
  dsimp [checkEntry]
  exact ⟨by omega, by congr 1 <;> omega⟩

theorem calendar_index (y m : Nat) (lo : 1 ≤ m) (hi : m ≤ 12) :
    let i := y%400*12+m-1
    i < 4800 ∧ calendarEntry i = days y m := by
  dsimp [calendarEntry]
  constructor
  · omega
  · refine Eq.trans ?_ (calendar_cycle y m)
    · congr 1 <;> omega
end Hami.Fields
