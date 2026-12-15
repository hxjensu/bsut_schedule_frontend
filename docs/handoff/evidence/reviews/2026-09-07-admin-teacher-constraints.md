# Admin teacher constraints batch review

Date: 2026-09-07
Verdict: accepted after one correction cycle

## Delivered

- Added a direct, validated `GET /admin/teacher_time_constraints` source-table read.
- Added database uniqueness for teacher/time-slot/week/day/semester cells and a weekday check.
- Made duplicate creates return `409` and fixed faculty/kafedra ownership resolution for constraint writes.
- Moved schedule recommendations from the materialized view to the authoritative table.
- Made an unavailable `both` mark apply to odd and even recommendations.
- Added the Rails administrator teacher search, semester/week rails, tri-state constraint grid and schedule preview.
- Added private uncached resilience boundaries, a dry-validation toggle contract, a dry-monads operation, small controllers and Russian accessible copy.
- Added department-aware teacher search with escaped wildcard input and a 50-row server limit.

## Review corrections

The first review rejected the batch because inherited `both` restrictions were not visible in odd/even grids, the copy promised department search that the API did not perform, prerequisite catalog failures could look like empty schedules, and teacher search was unbounded. The correction made the Rails presenter use the engine's effective-state precedence, turned inherited blocks into links to the “Каждую неделю” period, implemented bounded department-aware search, and rendered prerequisite failures explicitly. The second review accepted all corrections.

## Verification

- Ruby syntax checks passed for all changed API and Rails files.
- Rails `zeitwerk:check`, route generation and asset precompilation passed in the running container before the environment rollover.
- The live API returned `201` for create, immediate `200` direct-read visibility, `409` for duplicate, `422` for day 7 and `204` for delete; the disposable row was removed.
- A live Hanami runner check proved that an unavailable `both` row blocks an odd-week placement.
- The authenticated Rails `/admin/teachers` page loaded with the expected Russian navigation and search form before the rollover.
- Locale YAML parsing and the migrated database structure constraints pass current static checks.

Docker Desktop's Windows service stopped during the environment rollover. The post-correction search SQL and inherited-state rendering therefore still need a live walkthrough after the service is started with administrator privileges. This does not replace the successful pre-correction CRUD and page-load evidence.
