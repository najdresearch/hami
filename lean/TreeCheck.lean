import Hami.Decision

-- Audit the packed buffers built from the two pinned fonts. All offsets
-- are measured in 16-bit words except the directory and byte alphabet.
namespace Hami.Decision.Audit

structure Pool where
  bytes : ByteArray
  glyphs : Nat

def word (data : ByteArray) (i : Nat) : Nat :=
  data[2*i]!.toNat + 256 * data[2*i+1]!.toNat

def atWord (p : Pool) := word p.bytes
def offset (p : Pool) (r : Nat) :=
  atWord p (256+2*r) + 65536 * atWord p (257+2*r)

def page (p : Pool) (id : Nat) : Array Nat := Id.run do
  if id == 0 then return Array.replicate 32 0
  let start := offset p id
  let mask := atWord p start + 65536 * atWord p (start+1)
  let mut row := #[]
  let mut j := start+2
  for i in [:32] do
    if mask.testBit i then
      row := row.push (atWord p j)
      j := j+1
    else row := row.push 0
  return row

def code (p : Pool) (r side distance : Nat) : Except String Nat := do
  let address := offset p r
  let start := address % 2147483648
  let h := atWord p start + 65536 * atWord p (start+1)
  let left := h % 128
  let right := (h/128)%128 + (h/16384)%128
  unless distance > 0 && distance <= (if side == 0 then left else right) do
    throw "probe exceeds rule context"
  let j := (if side == 0 then 0 else left) + distance - 1
  if address < 2147483648 then return atWord p (start+2+j)
  return atWord p p.bytes[2*(start+2)+j]!.toNat

-- Strip prefix guards while checking their required symbols and jump ends.
def leaf (p : Pool) (id : Nat) : Except String (Array Nat) := do
  if id == 0 then return #[]
  let start := offset p id
  let len := atWord p start
  if len >= 65534 then throw "expected leaf"
  let mut rows := #[]
  let mut guards : List (Nat × Nat × Nat × Nat) := []
  let mut cursor := start+1
  let stop := cursor+len
  for _ in [:len] do
    if cursor >= stop then break
    guards := guards.filter (fun g => g.1 != cursor)
    let item := atWord p cursor
    if item >= 61440 then
      let l := item/16%16
      let r := item%16
      let endPos := cursor+2+l+r+atWord p (cursor+1)
      if endPos > stop then throw "prefix jump outside leaf"
      guards := (endPos,cursor+2,l,r) :: guards
      cursor := cursor+2+l+r
    else
      for (limit,base,l,r) in guards do
        if cursor >= limit then throw "invalid prefix target"
        for j in [:l+r] do
          let actual ← code p item (if j < l then 0 else 1) (if j < l then j+1 else j-l+1)
          if actual != atWord p (base+j) then throw "incorrect prefix"
      rows := rows.push item
      cursor := cursor+1
  if cursor != stop || guards.any (fun g => g.1 != stop) then throw "incomplete leaf"
  return rows

-- Evaluate each decision independently for the complete font alphabet.
-- The fallback is also the unfiltered list that the parent must supply.
def verify (p : Pool) (id : Nat) (rows : Array Nat)
    (seen : Std.HashMap Nat (Array Nat)) (fuel : Nat) :
    Except String (Std.HashMap Nat (Array Nat)) := do
  match fuel with
  | 0 => throw "tree exceeds depth budget"
  | fuel+1 =>
    if let some original := seen[id]? then
      if rows != original then throw "branch changed priority or membership"
      return seen
    let pos := offset p id
    if atWord p pos == 65534 then
      unless fuel == 4 do throw "nested forest"
      let mut used := 0
      let mut checked := seen
      for i in [:atWord p (pos+1)] do
        let size := atWord p (pos+2+2*i)
        let child := atWord p (pos+3+2*i)
        let part := rows.extract used (used+size)
        checked ← verify p child part checked fuel
        used := used+size
      unless used == rows.size do throw "invalid forest partition"
      return checked.insert id rows
    if atWord p pos != 65535 then
      if (← leaf p id) != rows then throw "leaf changed ordered rules"
      return seen.insert id rows
    if (← leaf p (atWord p (pos+2))) != rows then throw "incorrect mark fallback"
    let key := atWord p (pos+1)
    let lo := atWord p (pos+3)
    let hi := atWord p (pos+4)
    unless lo <= hi && hi*32 < p.glyphs do throw "invalid page limits"
    let mut expected : Array (Array Nat) := Array.replicate p.glyphs #[]
    for rule in rows do
      let c ← code p rule (key%2) (key/2)
      if c >= 61440 then
        let gid := c-61440
        if gid >= p.glyphs then throw "invalid literal"
        expected := expected.modify gid (fun xs => xs.push rule)
      else if c != 0 then
        let base := offset p c
        for j in [:(p.glyphs+15)/16] do
          let bits := atWord p (base+j)
          if bits == 0 then continue
          for b in [:16] do
            if bits.testBit b then
              expected := expected.modify (16*j+b) (fun xs => xs.push rule)
    let mut checked := seen
    for j in [:(p.glyphs+31)/32] do
      let ref := if j < lo || j > hi then 0 else atWord p (pos+5+j-lo)
      let slots := page p ref
      for i in [:min 32 (p.glyphs-j*32)] do
        let child := slots[i]!
        let want := expected[32*j+i]!
        if child == 0 then
          unless want.isEmpty do throw "missing branch"
        else
          checked ← verify p child want checked fuel
    return checked.insert id rows

-- Read the runtime's transposed glyph-to-group rows back as sets of glyphs.
structure Routes where
  groups : Array Nat
  entries : Std.HashMap Nat (Nat × Nat)

def routes (p : Pool) (data : ByteArray) : Except String Routes := do
  let w := word data
  let n := w 0
  let base := 1+2*n
  let width := w base
  unless width > 0 && width ≤ 255 do throw "invalid route width"
  let start := base+1+2*n
  let mut masks := Array.replicate width 0
  for g in [:p.glyphs] do
    let pos := start + w (start+g)
    unless pos ≥ start+p.glyphs && 2*(pos+1+w pos) ≤ data.size do
      throw "invalid route row"
    for j in [:w pos] do
      let k := w (pos+j+1)
      unless k < width do throw "invalid route index"
      masks := masks.modify k (fun v => v ||| (1 <<< g))
  let mut entries := {}
  for j in [:n] do
    let id := w (1+2*j)
    let a := w (base+1+j)
    let b := w (base+1+n+j)
    unless a < 4096 && a%256 < width && b%256 ≤ width && b/256 ≤ width do
      throw "invalid route flags"
    if entries.contains id then throw "duplicate route"
    entries := entries.insert id (a,b)
  return ⟨masks,entries⟩

def symbols (p : Pool) (id : Nat) : Nat := Id.run do
  if id == 0 then return 0
  if id ≥ 61440 then return 1 <<< (id%4096)
  let mut out := 0
  for i in [:(p.glyphs+15)/16] do
    out := out ||| (atWord p (offset p id+i) <<< (16*i))
  return out

def header (p : Pool) (r : Nat) : Nat :=
  let i := offset p r % 2147483648
  atWord p i + 65536 * atWord p (i+1)

def relevant (p : Pool) (r : Nat) : Bool :=
  let h := header p r
  h/2097152 != 0 || (h/128)%128 != 0

-- Resolve calls by lookup id, regardless of serialization order. Every
-- bucket in this index is checked against the packed program below.
def nestedIndex (spec : ByteArray) : Std.HashMap Nat (Std.HashSet Nat) := Id.run do
  let mut out := {}
  let mut pos := 1
  for _ in [:word spec 0] do
    let id := word spec pos
    let n := word spec (pos+1)
    pos := pos+2
    let mut refs : Std.HashSet Nat := {}
    for _ in [:n] do
      let count := word spec (pos+1)
      pos := pos+2
      for _ in [:count] do
        refs := refs.insert (word spec pos)
        pos := pos+1
    out := out.insert id refs
  return out

def eitherSide (p : Pool) (id r lmask rmask : Nat) : Except String Unit := do
  let h := header p r
  let side := if h%128 > 0 then 0 else 1
  let mask := if side == 0 then lmask else rmask
  let skip := symbols p (atWord p (offset p id))
  let required := symbols p (← code p r side 1) ||| skip ||| (1 <<< 133) ||| (1 <<< 134)
  unless required &&& mask == required do throw "incomplete shared alternative"

-- A positive filter admits every possible immediate neighbor, including
-- skipped marks. An exclusion requires a definite first, unit-step no-op.
def certifyRoute (p : Pool) (nested : Std.HashMap Nat (Std.HashSet Nat)) (v : Routes) (id : Nat) (buckets : Array (Array Nat)) :
    Except String Unit := do
  let some (src,gate) := v.entries[id]? | return ()
  let heads := v.groups[src%256]!
  let skip := symbols p (atWord p (offset p id))
  let mut effective : Std.HashSet Nat := {}
  let mut leading : Std.HashSet Nat := {}
  for gid in [:p.glyphs] do
    let rows := buckets[gid]!
    let active := !skip.testBit gid && rows.any (relevant p)
    unless heads.testBit gid == active do throw "incorrect vector source"
    if !active then continue
    leading := leading.insert rows[0]!
    if src.testBit 10 then
      let r := rows[0]!
      let lookup := offset p id
      let slot := (page p (atWord p (lookup+2+gid/32)))[gid%32]!
      unless rows.size == 1 && header p r == 268435456 && offset p r < 2147483648 &&
          atWord p (offset p slot) == 1 && atWord p (offset p slot+1) == r do
        throw "dependent vector edit"
    for r in rows do
      if relevant p r then effective := effective.insert r
  if src.testBit 11 then
    unless gate%256 > 0 && gate/256 > 0 && src/256 == 8 do throw "invalid alternative flags"
    let l := v.groups[gate%256-1]!
    let r := v.groups[gate/256-1]!
    for ref in effective do
      if header p ref == 2097152 then
        unless offset p ref < 2147483648 do throw "packed call"
        let child := atWord p (offset p ref+2)
        unless child < 512 do throw "nonlocal call"
        let some targets := nested[child]? | throw "unknown call"
        for t in targets do
          -- The parent ignores the nested cursor. Only edits matter here.
          if header p t / 2097152 > 0 then eitherSide p child t l r
      else eitherSide p id ref l r
    return ()
  for side in [:2] do
    let idx := if side == 0 then gate%256 else gate/256
    if idx == 0 then continue
    let mask := v.groups[idx-1]!
    if src.testBit (8+side) then
      unless mask &&& skip == 0 do throw "negative route includes skipped glyph"
      for r in leading do
        unless header p r == (if side == 0 then 1 else 16384) do
          throw "invalid blocking rule"
        let allowed := symbols p (← code p r side 1)
        unless mask &&& allowed == mask do throw "unsafe negative route"
    else
      let mut needed := skip ||| (1 <<< 133) ||| (1 <<< 134)
      let mut predicates : Std.HashSet Nat := {}
      for r in effective do predicates := predicates.insert (← code p r side 1)
      for c in predicates do needed := needed ||| symbols p c
      unless needed &&& mask == needed do throw "incomplete positive route"

def audit (p : Pool) (spec data : ByteArray) : Except String Nat := do
  let nested := nestedIndex spec
  let v ← routes p data
  let mut remaining := v.entries
  let mut seen := {}
  let mut cursor := 0
  for _ in [:word spec 0] do
    let id := word spec (cursor+1)
    let n := word spec (cursor+2)
    cursor := cursor+2
    let mut wanted := Array.replicate p.glyphs #[]
    for _ in [:n] do
      let gid := word spec (cursor+1)
      let size := word spec (cursor+2)
      cursor := cursor+2
      let mut values := #[]
      for _ in [:size] do
        cursor := cursor+1
        values := values.push (word spec cursor)
      wanted := wanted.set! gid values
    certifyRoute p nested v id wanted
    remaining := remaining.erase id
    let base := offset p id
    for j in [:(p.glyphs+31)/32] do
      let slots := page p (atWord p (base+2+j))
      for i in [:min 32 (p.glyphs-j*32)] do
        let ref := slots[i]!
        let rows := wanted[j*32+i]!
        if ref == 0 then
          unless rows.isEmpty do throw "missing first glyph"
        else
          seen ← verify p ref rows seen 5
  if (cursor+1)*2 != spec.size then throw "incomplete reference"
  unless remaining.isEmpty do throw "unknown vector lookup"
  return seen.size
end Hami.Decision.Audit

def main (args : List String) : IO Unit := do
  let [path, count, spec, schedule] := args | throw (IO.userError "expected pool, glyph count, reference and routes")
  let data ← IO.FS.readBinFile path
  let original ← IO.FS.readBinFile spec
  let routing ← IO.FS.readBinFile schedule
  match Hami.Decision.Audit.audit ⟨data,count.toNat!⟩ original routing with
  | .error msg => throw (IO.userError msg)
  | .ok n => IO.println s!"Audited {n} unique ordered nodes"
