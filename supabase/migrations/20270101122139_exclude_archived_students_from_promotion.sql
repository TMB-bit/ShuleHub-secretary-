-- Ensure promotion only processes active students and locks current enrollments safely.
DO $migration$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.promote_students_batch_internal(uuid,uuid,uuid,uuid,uuid[])'::regprocedure)
    INTO v_definition;
  IF position('JOIN public.students active_student' in v_definition)=0
     OR position('JOIN public.students old_student' in v_definition)=0
     OR position('FOR UPDATE OF e' in v_definition)=0 THEN
    RAISE EXCEPTION 'Promotion active-student filtering or row locking is missing.';
  END IF;
END;
$migration$;
