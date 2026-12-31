import Lake
open Lake DSL

package hami where
  version := v!"0.1.0"

lean_lib Hami where
  globs := #[.one `Hami, .submodules `Hami]

@[default_target]
lean_exe hami where
  root := `Main
  -- Lean 4.19's bundled linker otherwise emits a segment rejected by recent dyld.
  moreLinkArgs := if System.Platform.isOSX then #["-Wl,-no_data_const", "-Wl,-dead_strip", "-Wl,-S"] else #[]

lean_exe regexbuild where
  root := `RegexBuild
  moreLinkArgs := if System.Platform.isOSX then #["-Wl,-no_data_const", "-Wl,-dead_strip"] else #[]

lean_exe treecheck where
  root := `TreeCheck
  moreLinkArgs := if System.Platform.isOSX then #["-Wl,-no_data_const", "-Wl,-dead_strip"] else #[]
