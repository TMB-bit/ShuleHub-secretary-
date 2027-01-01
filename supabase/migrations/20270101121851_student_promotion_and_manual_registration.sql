-- Manual student registration and atomic promotion to the next academic year.
-- The promotion function keeps the current-year enrollment intact and creates a new enrollment
-- for the next year, copying compulsory, combination and eligible optional subjects.

DO $migration$
DECLARE v_definition text; v_updated text;
BEGIN
  SELECT pg_get_functiondef('public.register_students_batch_internal(uuid,uuid,uuid,jsonb,text)'::regprocedure)
    INTO v_definition;
  v_updated := replace(
    v_definition,
    'IF p_source NOT IN (''base_excel'',''matrix_excel'') THEN',
    'IF p_source NOT IN (''base_excel'',''matrix_excel'',''manual'') THEN'
  );
  IF v_updated = v_definition THEN
    IF position('''manual''' in v_definition) = 0 THEN
      RAISE EXCEPTION 'Could not extend student registration source allow-list.';
    END IF;
  ELSE
    EXECUTE v_updated;
  END IF;
END;
$migration$;

ALTER TABLE public.student_subject_history
  DROP CONSTRAINT IF EXISTS student_subject_history_source_check;
ALTER TABLE public.student_subject_history
  ADD CONSTRAINT student_subject_history_source_check
  CHECK (source = ANY (ARRAY['base_excel','matrix_excel','optional_excel','manual','promotion']));

CREATE OR REPLACE FUNCTION private.student_class_grade_number(p_name text)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_name text := lower(coalesce(p_name,''));
  v_match text[];
BEGIN
  v_match := regexp_match(v_name,
    '(form|fomu|kidato[[:space:]]+cha|kidato|darasa[[:space:]]+la|darasa|standard|std|class|grade|year|level)[[:space:]]*([0-9]+)');
  IF v_match IS NOT NULL THEN RETURN v_match[2]::integer; END IF;

  IF v_name ~ '\m(one|first|kwanza)\M' THEN RETURN 1; END IF;
  IF v_name ~ '\m(two|second|pili)\M' THEN RETURN 2; END IF;
  IF v_name ~ '\m(three|third|tatu)\M' THEN RETURN 3; END IF;
  IF v_name ~ '\m(four|fourth|nne)\M' THEN RETURN 4; END IF;
  IF v_name ~ '\m(five|fifth|tano)\M' THEN RETURN 5; END IF;
  IF v_name ~ '\m(six|sixth|sita)\M' THEN RETURN 6; END IF;
  IF v_name ~ '\m(seven|seventh|saba)\M' THEN RETURN 7; END IF;
  IF v_name ~ '\m(eight|eighth|nane)\M' THEN RETURN 8; END IF;

  IF v_name ~ '\m(vii)\M' THEN RETURN 7; END IF;
  IF v_name ~ '\m(vi)\M' THEN RETURN 6; END IF;
  IF v_name ~ '\m(v)\M' THEN RETURN 5; END IF;
  IF v_name ~ '\m(iv)\M' THEN RETURN 4; END IF;
  IF v_name ~ '\m(iii)\M' THEN RETURN 3; END IF;
  IF v_name ~ '\m(ii)\M' THEN RETURN 2; END IF;
  IF v_name ~ '\m(i)\M' THEN RETURN 1; END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.student_class_stream_key(p_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT btrim(regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(lower(coalesce(p_name,'')),
            '^(form|fomu|kidato([[:space:]]+cha)?|darasa([[:space:]]+la)?|standard|std|class|grade|year|level)[[:space:]]*',
            '', 'i'),
          '[0-9]+', ' ', 'g'),
        '\m(one|first|kwanza|two|second|pili|three|third|tatu|four|fourth|nne|five|fifth|tano|six|sixth|sita|seven|seventh|saba|eight|eighth|nane|i|ii|iii|iv|v|vi|vii)\M',
        ' ', 'g'),
      '[^a-z0-9]+', ' ', 'g'),
    '[[:space:]]+', ' ', 'g'))
$function$;

CREATE OR REPLACE FUNCTION public.promote_students_batch_internal(p_school_id uuid, p_branch_id uuid, p_staff_id uuid, p_source_class_id uuid, p_repeat_student_ids uuid[] DEFAULT ARRAY[]::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_staff_role text;
  v_staff_status text;
  v_branch_level public.education_level;
  v_current_year public.academic_years%ROWTYPE;
  v_next_year public.academic_years%ROWTYPE;
  v_source_class public.classes%ROWTYPE;
  v_repeat_class_id uuid;
  v_promote_class_id uuid;
  v_repeat_class_name text;
  v_promote_class_name text;
  v_source_grade integer;
  v_terminal_grade integer;
  v_stream_key text;
  v_current_year_number integer;
  v_total integer := 0;
  v_repeat_count integer := 0;
  v_promote_count integer := 0;
  v_graduated_count integer := 0;
  v_promoted_done integer := 0;
  v_match_count integer := 0;
  v_repeat_ids uuid[] := coalesce(p_repeat_student_ids, ARRAY[]::uuid[]);
  v_student record;
  v_target_class_id uuid;
  v_target_combination_id uuid;
  v_source_combination_code text;
  v_new_enrollment_id uuid;
  v_subject_ids uuid[];
  v_is_repeat boolean;
BEGIN
  SELECT role,status INTO v_staff_role,v_staff_status
  FROM public.staff_accounts
  WHERE id=p_staff_id AND school_id=p_school_id AND branch_id=p_branch_id;

  IF v_staff_status IS DISTINCT FROM 'active'
     OR v_staff_role NOT IN ('secretary','teacher') THEN
    RAISE EXCEPTION 'Akaunti hii hairuhusiwi kuvusha wanafunzi.';
  END IF;

  SELECT level INTO v_branch_level
  FROM public.branch_levels
  WHERE school_id=p_school_id AND branch_id=p_branch_id
  ORDER BY created_at DESC LIMIT 1;
  IF v_branch_level IS NULL THEN
    RAISE EXCEPTION 'Ngazi ya tawi haijawekwa.';
  END IF;

  SELECT * INTO v_current_year
  FROM public.academic_years
  WHERE school_id=p_school_id AND branch_id=p_branch_id AND is_current
  ORDER BY starts_on DESC NULLS LAST LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Weka mwaka wa sasa wa masomo kabla ya kuvusha wanafunzi.';
  END IF;

  v_current_year_number := coalesce(
    extract(year FROM v_current_year.starts_on)::integer,
    nullif(substring(v_current_year.name FROM '([0-9]{4})'),'')::integer
  );
  IF v_current_year_number IS NULL THEN
    RAISE EXCEPTION 'Mwaka wa sasa hauna tarehe au jina linalotambulika.';
  END IF;

  SELECT * INTO v_next_year
  FROM public.academic_years ay
  WHERE ay.school_id=p_school_id AND ay.branch_id=p_branch_id
    AND coalesce(extract(year FROM ay.starts_on)::integer,
                 nullif(substring(ay.name FROM '([0-9]{4})'),'')::integer) > v_current_year_number
  ORDER BY ay.starts_on ASC NULLS LAST,
           coalesce(nullif(substring(ay.name FROM '([0-9]{4})'),'')::integer, 999999) ASC
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hakuna mwaka unaofuata uliosanidiwa. Ongeza mwaka unaofuata kwenye Mipangilio ya shule.';
  END IF;

  SELECT * INTO v_source_class
  FROM public.classes
  WHERE id=p_source_class_id AND school_id=p_school_id AND branch_id=p_branch_id
    AND level=v_branch_level;
  IF NOT FOUND OR (v_source_class.academic_year_id IS NOT NULL
                   AND v_source_class.academic_year_id <> v_current_year.id) THEN
    RAISE EXCEPTION 'Darasa ulilochagua si la mwaka wa sasa.';
  END IF;

  IF NOT private.staff_can_manage_student_class(
    p_staff_id,p_school_id,p_branch_id,p_source_class_id,NULL
  ) THEN
    RAISE EXCEPTION 'Huna ruhusa ya kuvusha wanafunzi wa darasa hili.';
  END IF;

  v_source_grade := private.student_class_grade_number(v_source_class.name);
  IF v_source_grade IS NULL THEN
    RAISE EXCEPTION 'Jina la darasa halitambuliki kwa mpangilio wa madarasa. Tumia majina kama Form 1, Form 2, Darasa la 1 au Standard 1.';
  END IF;
  v_stream_key := private.student_class_stream_key(v_source_class.name);
  v_terminal_grade := CASE v_branch_level
    WHEN 'primary' THEN 7
    WHEN 'secondary' THEN 4
    WHEN 'advanced' THEN 6
  END;

  SELECT count(*) INTO v_total
  FROM public.student_enrollments e
  JOIN public.students active_student ON active_student.id=e.student_id AND active_student.school_id=e.school_id AND active_student.status='active'
  WHERE e.school_id=p_school_id AND e.branch_id=p_branch_id
    AND e.class_id=p_source_class_id AND e.academic_year_id=v_current_year.id
    AND e.status='active';
  IF v_total=0 THEN
    RAISE EXCEPTION 'Hakuna wanafunzi hai kwenye darasa hili kwa mwaka wa sasa.';
  END IF;

  IF cardinality(v_repeat_ids) <>
     (SELECT count(DISTINCT item_id) FROM unnest(v_repeat_ids) AS item(item_id)) THEN
    RAISE EXCEPTION 'Orodha ya wanafunzi wanaorudia ina majina yaliyojirudia.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM unnest(v_repeat_ids) AS item(student_id)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.student_enrollments e
      JOIN public.students active_student ON active_student.id=e.student_id AND active_student.school_id=e.school_id AND active_student.status='active'
      WHERE e.school_id=p_school_id AND e.branch_id=p_branch_id
        AND e.class_id=p_source_class_id AND e.academic_year_id=v_current_year.id
        AND e.status='active' AND e.student_id=item.student_id
    )
  ) THEN
    RAISE EXCEPTION 'Kuna mwanafunzi aliyechaguliwa ambaye hayupo kwenye darasa hili.';
  END IF;

  v_repeat_count := cardinality(v_repeat_ids);
  v_promote_count := v_total - v_repeat_count;

  IF EXISTS (
    SELECT 1
    FROM public.student_enrollments old_e
    JOIN public.students old_student ON old_student.id=old_e.student_id AND old_student.school_id=old_e.school_id AND old_student.status='active'
    JOIN public.student_enrollments next_e
      ON next_e.student_id=old_e.student_id
     AND next_e.school_id=old_e.school_id
     AND next_e.branch_id=old_e.branch_id
     AND next_e.academic_year_id=v_next_year.id
     AND next_e.status='active'
    WHERE old_e.school_id=p_school_id AND old_e.branch_id=p_branch_id
      AND old_e.class_id=p_source_class_id AND old_e.academic_year_id=v_current_year.id
      AND old_e.status='active'
  ) THEN
    RAISE EXCEPTION 'Baadhi ya wanafunzi tayari wana usajili hai wa mwaka unaofuata. Hakuna aliyebadilishwa.';
  END IF;

  -- Find the same grade in the next year for students repeating.
  IF v_repeat_count > 0 THEN
    SELECT count(*) INTO v_match_count
    FROM public.classes c
    WHERE c.school_id=p_school_id AND c.branch_id=p_branch_id AND c.level=v_source_class.level
      AND c.academic_year_id=v_next_year.id
      AND private.student_class_grade_number(c.name)=v_source_grade
      AND private.student_class_stream_key(c.name)=v_stream_key;
    IF v_match_count=0 THEN
      SELECT count(*) INTO v_match_count
      FROM public.classes c
      WHERE c.school_id=p_school_id AND c.branch_id=p_branch_id AND c.level=v_source_class.level
        AND c.academic_year_id IS NULL
        AND private.student_class_grade_number(c.name)=v_source_grade
        AND private.student_class_stream_key(c.name)=v_stream_key;
    END IF;
    IF v_match_count<>1 THEN
      RAISE EXCEPTION 'Darasa la kurudia kwa mwaka % halijapatikana au lina utata. Kagua madarasa ya mwaka huo.',v_next_year.name;
    END IF;
    SELECT c.id,c.name INTO v_repeat_class_id,v_repeat_class_name
    FROM public.classes c
    WHERE c.school_id=p_school_id AND c.branch_id=p_branch_id AND c.level=v_source_class.level
      AND (c.academic_year_id=v_next_year.id OR c.academic_year_id IS NULL)
      AND private.student_class_grade_number(c.name)=v_source_grade
      AND private.student_class_stream_key(c.name)=v_stream_key
    ORDER BY (c.academic_year_id=v_next_year.id) DESC
    LIMIT 1;
  END IF;

  -- A final class graduates automatically unless explicitly marked to repeat.
  IF v_promote_count > 0 AND v_source_grade < v_terminal_grade THEN
    SELECT count(*) INTO v_match_count
    FROM public.classes c
    WHERE c.school_id=p_school_id AND c.branch_id=p_branch_id AND c.level=v_source_class.level
      AND c.academic_year_id=v_next_year.id
      AND private.student_class_grade_number(c.name)=v_source_grade+1
      AND private.student_class_stream_key(c.name)=v_stream_key;
    IF v_match_count=0 THEN
      SELECT count(*) INTO v_match_count
      FROM public.classes c
      WHERE c.school_id=p_school_id AND c.branch_id=p_branch_id AND c.level=v_source_class.level
        AND c.academic_year_id IS NULL
        AND private.student_class_grade_number(c.name)=v_source_grade+1
        AND private.student_class_stream_key(c.name)=v_stream_key;
    END IF;
    IF v_match_count<>1 THEN
      RAISE EXCEPTION 'Darasa linalofuata baada ya % kwa mwaka % halijapatikana au lina utata. Kagua mpangilio wa madarasa.',v_source_class.name,v_next_year.name;
    END IF;
    SELECT c.id,c.name INTO v_promote_class_id,v_promote_class_name
    FROM public.classes c
    WHERE c.school_id=p_school_id AND c.branch_id=p_branch_id AND c.level=v_source_class.level
      AND (c.academic_year_id=v_next_year.id OR c.academic_year_id IS NULL)
      AND private.student_class_grade_number(c.name)=v_source_grade+1
      AND private.student_class_stream_key(c.name)=v_stream_key
    ORDER BY (c.academic_year_id=v_next_year.id) DESC
    LIMIT 1;
  END IF;

  FOR v_student IN
    SELECT e.id AS enrollment_id,e.student_id,e.combination_id
    FROM public.student_enrollments e
    JOIN public.students active_student ON active_student.id=e.student_id AND active_student.school_id=e.school_id AND active_student.status='active'
    WHERE e.school_id=p_school_id AND e.branch_id=p_branch_id
      AND e.class_id=p_source_class_id AND e.academic_year_id=v_current_year.id
      AND e.status='active'
    ORDER BY e.enrolled_at,e.student_id
    FOR UPDATE OF e
  LOOP
    v_is_repeat := v_student.student_id = ANY(v_repeat_ids);
    IF v_is_repeat THEN
      v_target_class_id := v_repeat_class_id;
      v_repeat_count := v_repeat_count;
    ELSIF v_source_grade < v_terminal_grade THEN
      v_target_class_id := v_promote_class_id;
    ELSE
      v_graduated_count := v_graduated_count + 1;
      CONTINUE;
    END IF;

    v_target_combination_id := NULL;
    IF v_source_class.level='advanced' THEN
      SELECT cc.code INTO v_source_combination_code
      FROM public.class_combinations cc
      WHERE cc.id=v_student.combination_id AND cc.school_id=p_school_id
        AND cc.branch_id=p_branch_id AND cc.class_id=p_source_class_id
        AND cc.academic_year_id=v_current_year.id;
      IF v_source_combination_code IS NULL THEN
        RAISE EXCEPTION 'Combination ya mwanafunzi haipo kwa mwaka wa sasa.';
      END IF;
      SELECT cc.id INTO v_target_combination_id
      FROM public.class_combinations cc
      WHERE cc.school_id=p_school_id AND cc.branch_id=p_branch_id
        AND cc.class_id=v_target_class_id AND cc.academic_year_id=v_next_year.id
        AND lower(cc.code)=lower(v_source_combination_code)
      LIMIT 1;
      IF v_target_combination_id IS NULL THEN
        RAISE EXCEPTION 'Combination % haijawekwa kwenye darasa % la mwaka %.',v_source_combination_code,
          CASE WHEN v_is_repeat THEN v_repeat_class_name ELSE v_promote_class_name END,v_next_year.name;
      END IF;
    END IF;

    SELECT coalesce(array_agg(DISTINCT q.subject_id),ARRAY[]::uuid[])
    INTO v_subject_ids
    FROM (
      SELECT s.id AS subject_id
      FROM public.subjects s
      WHERE s.school_id=p_school_id AND s.branch_id=p_branch_id
        AND s.level=v_source_class.level AND s.is_offered AND s.is_compulsory
        AND s.subject_kind='subject'
      UNION
      SELECT cs.subject_id
      FROM public.combination_subjects cs
      WHERE v_target_combination_id IS NOT NULL
        AND cs.combination_id=v_target_combination_id
        AND cs.class_id=v_target_class_id
        AND cs.academic_year_id=v_next_year.id
        AND cs.school_id=p_school_id AND cs.branch_id=p_branch_id
      UNION
      SELECT ss.subject_id
      FROM public.student_subjects ss
      JOIN public.subjects s ON s.id=ss.subject_id
        AND s.school_id=ss.school_id AND s.branch_id=ss.branch_id
      WHERE ss.school_id=p_school_id AND ss.branch_id=p_branch_id
        AND ss.enrollment_id=v_student.enrollment_id
        AND ss.status='active' AND NOT ss.is_compulsory
        AND s.level=v_source_class.level AND s.is_offered AND s.subject_kind='subject'
    ) q;

    IF cardinality(v_subject_ids)=0 THEN
      RAISE EXCEPTION 'Hakuna masomo yaliyowekwa kwa darasa la mwaka unaofuata.';
    END IF;

    INSERT INTO public.student_enrollments(
      school_id,branch_id,student_id,class_id,academic_year_id,status,combination_id
    ) VALUES (
      p_school_id,p_branch_id,v_student.student_id,v_target_class_id,v_next_year.id,'active',v_target_combination_id
    ) RETURNING id INTO v_new_enrollment_id;

    INSERT INTO public.student_subjects(
      school_id,branch_id,student_id,enrollment_id,subject_id,is_compulsory,status,assigned_by_staff_id
    )
    SELECT p_school_id,p_branch_id,v_student.student_id,v_new_enrollment_id,s.id,
      (s.is_compulsory OR EXISTS (
        SELECT 1 FROM public.combination_subjects cs
        WHERE cs.combination_id=v_target_combination_id AND cs.subject_id=s.id
          AND cs.school_id=p_school_id AND cs.branch_id=p_branch_id
      )),
      'active',p_staff_id
    FROM public.subjects s
    WHERE s.id=ANY(v_subject_ids) AND s.school_id=p_school_id AND s.branch_id=p_branch_id
      AND s.is_offered AND s.subject_kind='subject';

    INSERT INTO public.student_subject_history(
      school_id,branch_id,student_id,enrollment_id,subject_id,action,source,changed_by_staff_id
    )
    SELECT p_school_id,p_branch_id,v_student.student_id,v_new_enrollment_id,s.id,
      'added','promotion',p_staff_id
    FROM public.subjects s
    WHERE s.id=ANY(v_subject_ids) AND s.school_id=p_school_id AND s.branch_id=p_branch_id
      AND s.is_offered AND s.subject_kind='subject';

    IF NOT v_is_repeat THEN v_promoted_done := v_promoted_done + 1; END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'current_year',v_current_year.name,
    'next_year',v_next_year.name,
    'source_class',v_source_class.name,
    'repeat_class',v_repeat_class_name,
    'promote_class',v_promote_class_name,
    'processed_count',v_total,
    'repeated_count',(SELECT count(*) FROM unnest(v_repeat_ids)),
    'promoted_count',v_promoted_done,
    'graduated_count',v_graduated_count
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.student_class_grade_number(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.student_class_stream_key(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.promote_students_batch_internal(uuid,uuid,uuid,uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.student_class_grade_number(text) TO service_role;
GRANT EXECUTE ON FUNCTION private.student_class_stream_key(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.promote_students_batch_internal(uuid,uuid,uuid,uuid,uuid[]) TO service_role;
