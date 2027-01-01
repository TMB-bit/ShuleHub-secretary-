DO $migration$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.register_students_batch_internal(uuid,uuid,uuid,jsonb,text)'::regprocedure)
  INTO v_definition;
  v_definition := replace(
    v_definition,
    'Mstari wa %: Combination hutumika kwa Advanced pekee.',
    'Mstari wa %: Combination hutumika kwa Advanced pekee.'
  );
  -- Make the row number argument explicit for this RAISE placeholder.
  v_definition := replace(
    v_definition,
    'RAISE EXCEPTION ''Mstari wa %: Combination hutumika kwa Advanced pekee.'';',
    'RAISE EXCEPTION ''Mstari wa %: Combination hutumika kwa Advanced pekee.'',v_index;'
  );
  EXECUTE v_definition;
END;
$migration$;