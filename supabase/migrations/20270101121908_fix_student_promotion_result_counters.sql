-- The base promotion function tracks the exact number of learners promoted.
DO $migration$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.promote_students_batch_internal(uuid,uuid,uuid,uuid,uuid[])'::regprocedure)
    INTO v_definition;
  IF position('v_promoted_done' in v_definition)=0 OR position('''promoted_count'',v_promoted_done' in v_definition)=0 THEN
    RAISE EXCEPTION 'Promotion result counters are not correctly configured.';
  END IF;
END;
$migration$;
