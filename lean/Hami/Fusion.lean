import Hami.Vector

namespace Hami.Fusion
variable {α : Type}

-- Lookup-major vs position-major execution. Only total, context-free
-- single-glyph functions enter the fused region, including identity on misses.
theorem pointwise (fs : List (α → α)) (input : List α) :
    fs.foldl (fun xs f => xs.map f) input =
      input.map (fun x => fs.foldl (fun a f => f a) x) := by
  induction fs generalizing input with
  | nil => simp
  | cons f fs ih =>
    simp only [List.foldl_cons, ih, List.map_map, Function.comp_def]

-- Lanes absent from the union of initial source masks cannot have a
-- first effective edit, even if the maps have overlapping ranges.
theorem absent (fs : List (α → α)) (x : α)
    (miss : ∀ f ∈ fs, f x = x) :
    fs.foldl (fun a f => f a) x = x := by
  induction fs with
  | nil => rfl
  | cons f fs ih =>
    rw [List.foldl_cons, miss f (by simp)]
    exact ih (fun g hg => miss g (by simp [hg]))

-- The low lane receives the high lane's least significant bit.
theorem field_step (lo hi p q : BitVec 64) :
    (((hi >>> 1) &&& q) ++ (((lo >>> 1) ||| (hi <<< 63)) &&& p)) =
      (((hi ++ lo) >>> 1) &&& (q ++ p)) := by
  bv_decide

theorem carry (lo hi : BitVec 64) :
    ((0 : BitVec 64) ++ (hi >>> 57)) = ((hi ++ lo) >>> 121) := by
  bv_decide

-- For any start, its block contains every symbol in a fragment of length ≤8.
theorem covered (start j : Nat) (hj : j < 8) :
    121 * (start / 121) ≤ start + j ∧ start+j < 121*(start/121)+128 := by
  omega
end Hami.Fusion
