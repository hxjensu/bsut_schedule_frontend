# Admin React redesign

## Direction

Use a quiet scheduling workspace with a dark ink navigation rail, warm white data surfaces, a muted wine action color, and the existing Manrope and Unbounded type assets. The timetable stays a table with its current rows, time columns, event density, and scrolling. Side panels keep the lesson context and searchable source data close to the table.

The schedule concept is [schedule-concept.png](schedule-concept.png). It is a direction reference, not production UI or an authoritative data fixture.

## Shared shell

- Keep navigation fixed on the left at desktop, grouped by planning, reference data, and system tools. The selected route has a quiet wine surface and a distinct icon tile.
- Keep account identity and sign-out at the bottom of the rail. Do not add a product name or marketing copy.
- Use a pale neutral canvas around white work surfaces. Keep borders fine, shadows restrained, and actions visually distinct through icon, label, and hierarchy.
- Use a large serif page title with the existing sans-serif type for controls, tables, and body text.
- Preserve keyboard focus, visible field labels, table scrolling, permission states, and reduced-motion preferences.

## Schedule workspace

- Keep the timetable as the dominant data structure. Preserve its six weekdays, group rows, time slots, lesson content, and current table behavior.
- Keep workload and lesson details in adjacent panels. Large searchable lists stay in collapsible sections instead of being compressed into selectors.
- Make add, move, copy, fill, edit, and delete operations visibly distinct. Preserve staged confirmation and server validation.
- Use wine for the active day, selected lesson, and primary save action. Keep error and loading states tied to real requests.

## Implementation status

This concept covers the shell and schedule workspace. Other React pages use the same shell and tokens while keeping their existing tables, fields, and workflows. Remaining Rails-rendered admin routes still need React parity and a page-by-page design pass.
