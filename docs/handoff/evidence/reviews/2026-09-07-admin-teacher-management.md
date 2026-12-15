# Admin teacher management batch review

Date: 2026-09-07
Verdict: accepted after one correction cycle

## Delivered

- Added role-aware Rails editing for teacher identity, post, academic degree, academic title and part-time status.
- Added a direct `GET /admin/teachers/:teacher_id/kafedras` API read and Rails department search, add and remove flows without large relation dropdowns.
- Enforced one membership per teacher and department, remapping legacy workload and event references before deduplication.
- Replaced destructive membership cascades with `ON DELETE RESTRICT` and mapped duplicate or in-use operations to `409`.
- Preserved API scope authorization and added an independent Rails role gate for department mutations.
- Kept the selected teacher visible after a successful surname change.

## Review corrections

The first review rejected the batch because an optional blank middle name could block unrelated profile changes, membership creation wrote raw request parameters after separate validation, a concurrent reference insert could turn membership deletion into a `500`, and a renamed teacher could disappear after redirect. The correction made the middle name optional and omitted blank values, persisted contract-filtered membership attributes, mapped foreign-key races to `409`, and redirected successful identity updates through the new full-name query. It also added a Rails operation-level department-role gate and mapped membership-update uniqueness collisions to `409`. The second review accepted the batch.

## Verification

- Ruby syntax passed for the changed API actions, migration, Rails contracts, operations and controllers.
- Rails `zeitwerk:check`, route generation, locale parsing and ERB compilation passed locally.
- The reviewer accepted the migration's reference-preserving deduplication, unique constraint and `RESTRICT` foreign keys, plus the controller/operation boundaries, role gates, form semantics and responsive design.
- No test files were added, following the project instruction.

The hardened membership migration has since been applied to the live development and test databases. A post-correction profile and department mutation walkthrough remains a separate runtime follow-up.
