# Administrator redesign scope

## Pages

- Schedule builder, schedule analysis, generation, combined review, and teacher wishes
- Workload
- Teachers
- Excel import
- Monitoring
- Overview and aggregate schedule
- Accounts and credentials
- Notices and notice export
- Calendar, week types, periods, semesters, and group semesters
- Holidays, room reservations, weekday transfers, and lesson transfers
- Student groups

## Existing behavior to preserve

- Existing routes, API calls, data, permission checks, and CRUD operations
- Schedule grid and table structure, drag-and-drop, multi-cell selection, copying, editing, deletion, and the workload side panel
- Search and filtering, including dependent data refresh after context changes
- Calendar week types, holidays, non-working days, reservations, and both transfer workflows
- Loading, empty, error, success, and disabled states
- Keyboard navigation, visible focus, and scroll/selection preservation after navigation and saves

## Out of scope

- Public/student pages and backend business-rule changes
- New administrator pages, actions, or data sources
- Renaming existing routes or adding product branding
- References page: already approved and frozen; do not redesign or restyle it further
