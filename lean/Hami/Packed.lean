import Std

namespace Hami.Packed

-- Field widths of the direct lookup instruction, least significant first.
def pack (back input ahead actions replace : Nat) : Nat :=
  back + 128 * (input + 128 * (ahead + 128 * (actions + 128 * replace)))

theorem header (b i a n r : Nat)
    (hb : b < 128) (hi : i < 128) (ha : a < 128) (hn : n < 128) (hr : r < 16) :
    let h := pack b i a n r
    h < 4294967296 ∧ h % 128 = b ∧ (h / 128) % 128 = i ∧
      (h / 16384) % 128 = a ∧ (h / 2097152) % 128 = n ∧
      h / 268435456 = r ∧ h % 65536 + 65536 * (h / 65536) = h := by
  dsimp [pack]
  omega

-- A prefix may reject a consecutive range only when every match implies
-- the prefix. The first surviving rule is unchanged even with duplicates.
theorem skip (hit : α → Bool) (block tail : List α) (condition : Prop)
    (necessary : ∀ x ∈ block, hit x = true → condition) (failed : ¬ condition) :
    (block ++ tail).find? hit = tail.find? hit := by
  induction block with
  | nil => rfl
  | cons x xs ih =>
    have hx : hit x = false := by
      cases h : hit x with
      | false => rfl
      | true => exact False.elim (failed (necessary x (by simp) h))
    simpa [List.find?, hx] using ih (fun y hy => necessary y (by simp [hy]))
end Hami.Packed
