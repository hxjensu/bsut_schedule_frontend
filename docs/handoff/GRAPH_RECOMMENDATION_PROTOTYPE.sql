-- Experimental only: PostgreSQL remains authoritative.
-- Build a small, bounded graph of observed teaching relationships and rank
-- candidate teachers/rooms for a workload requirement.
WITH RECURSIVE teacher_edges AS (
  SELECT
    'subject'::text AS from_type,
    cs.subject_id::text AS from_id,
    'teacher'::text AS to_type,
    ta.teacher_on_kafedra_id::text AS to_id,
    COUNT(*)::integer AS weight
  FROM teaching_assignments ta
  JOIN study_load_requirements slr ON slr.id = ta.load_requirement_id
  JOIN curriculum_streams cs ON cs.id = slr.stream_id
  GROUP BY ta.teacher_on_kafedra_id, cs.subject_id
),
room_edges AS (
  SELECT
    'subject'::text AS from_type,
    cs.subject_id::text AS from_id,
    'room'::text AS to_type,
    arr.room_id::text AS to_id,
    COUNT(*)::integer AS weight
  FROM assignment_room_references arr
  JOIN teaching_assignments ta ON ta.id = arr.teaching_assignment_id
  JOIN study_load_requirements slr ON slr.id = ta.load_requirement_id
  JOIN curriculum_streams cs ON cs.id = slr.stream_id
  GROUP BY cs.subject_id, arr.room_id
),
graph AS (
  SELECT * FROM teacher_edges
  UNION ALL
  SELECT * FROM room_edges
),
target AS (
  SELECT cs.subject_id::text AS subject_id
  FROM study_load_requirements slr
  JOIN curriculum_streams cs ON cs.id = slr.stream_id
  WHERE slr.id = :load_requirement_id
)
SELECT
  graph.to_type,
  graph.to_id,
  graph.weight AS observed_count
FROM graph
JOIN target ON graph.from_type = 'subject' AND graph.from_id = target.subject_id
ORDER BY graph.weight DESC, graph.to_id
LIMIT 50;

-- This baseline intentionally excludes authorization, availability and time
-- conflicts. The scheduling API must revalidate every candidate before use.
