import Hami.ArabicBoundary
import Hami.Routing84
import Hami.Sequence83
import Hami.Fusion
import Hami.Vector
import Hami.Multi
import Hami.Decision
import Hami.Tagged
import Hami.Shared
import Hami.Stream
import Hami.Packed
import Hami.Fields
import Hami.Regex
import Hami.Machine
#print axioms Hami.optimized_correct
#print axioms Hami.bounded
#print axioms Hami.no_overlap
#print axioms Hami.trim_keeps_code
#print axioms Hami.guarded_context
#print axioms Hami.explicit_name
#print axioms Hami.private_date
#print axioms Hami.fast_correct
#print axioms Hami.Machine.paths
#print axioms Hami.Machine.unpack
#print axioms Hami.Machine.fusion
#print axioms Hami.Machine.accepts_correct
#print axioms Hami.Machine.run_correct
#print axioms Hami.Machine.unique_edges
#print axioms Hami.Machine.lossless
#print axioms Hami.Regex.accepts_correct
#print axioms Hami.Regex.certified_correct
#print axioms Hami.Regex.field_filter
#print axioms Hami.Fields.phone_update
#print axioms Hami.Fields.phone_correct
#print axioms Hami.Fields.checksum_correct
#print axioms Hami.Fields.calendar_cycle
#print axioms Hami.Fields.check_index
#print axioms Hami.Fields.calendar_index
#print axioms Hami.Packed.header
#print axioms Hami.Packed.skip
#print axioms Hami.Stream.project_bounds
#print axioms Hami.Stream.paint_preserves
#print axioms Hami.Stream.last_wins
#print axioms Hami.Stream.adjacent_correct
#print axioms Hami.Stream.reuse_correct
#print axioms Hami.Shared.fusion
#print axioms Hami.Shared.repair_exact
#print axioms Hami.Shared.window
#print axioms Hami.Shared.join_exact
#print axioms Hami.Shared.prune
#print axioms Hami.Shared.neighbor
#print axioms Hami.Shared.update_exact
#print axioms Hami.Shared.guard_left
#print axioms Hami.Shared.guard_right
#print axioms Hami.Shared.candidates
#print axioms Hami.Tagged.capture
#print axioms Hami.Tagged.compile_correct
#print axioms Hami.Tagged.first_capture
#print axioms Hami.Tagged.assertion_table
#print axioms Hami.Tagged.action_word
#print axioms Hami.Tagged.dictionary
#print axioms Hami.Tagged.repeat_consume
#print axioms Hami.Tagged.valid_trace
#print axioms Hami.Tagged.compose_paths
#print axioms Hami.Tagged.contiguous_exact
#print axioms Hami.Tagged.greedy_endpoints
#print axioms Hami.Decision.stable
#print axioms Hami.Decision.ordered
#print axioms Hami.Decision.rank
#print axioms Hami.Decision.probe_necessary

#print axioms Hami.Multi.projection
#print axioms Hami.Multi.transpose
#print axioms Hami.Multi.grouped
#print axioms Hami.Vector.left_pair
#print axioms Hami.Vector.right_pair
#print axioms Hami.Vector.eligibility
#print axioms Hami.Vector.batch
#print axioms Hami.Vector.restart
#print axioms Hami.Vector.alternative
#print axioms Hami.Vector.masked_batch
#print axioms Hami.Vector.blocker
#print axioms Hami.Vector.required
#print axioms Hami.Fusion.pointwise
#print axioms Hami.Fusion.absent
#print axioms Hami.Fusion.field_step
#print axioms Hami.Fusion.carry
#print axioms Hami.Fusion.covered
#print axioms Hami.Sequence83.best
#print axioms Hami.Sequence83.legal_trace
#print axioms Hami.Sequence83.recurrence
#print axioms Hami.Sequence83.signed_safe
#print axioms Hami.Sequence83.weight_offset
#print axioms Hami.Sequence83.compiled

#print axioms Hami.Routing84.no_false_rejection
#print axioms Hami.Routing84.duplicate_split
#print axioms Hami.Routing84.prune_iff
#print axioms Hami.ArabicBoundary.address_comma_protected
#print axioms Hami.ArabicBoundary.trim_only_removable
#print axioms Hami.ArabicBoundary.retains_protected
#print axioms Hami.ArabicBoundary.endOffset_bounded
