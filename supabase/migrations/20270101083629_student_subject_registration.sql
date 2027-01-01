-- Per-learner subject assignment and audit history.
INSERT INTO public.branch_levels (school_id, branch_id, level)
SELECT b.school_id, b.id,
  CASE WHEN lower(b.name) LIKE '%primary%' THEN 'primary'::public.education_level
       WHEN lower(b.name) LIKE '%advance%' THEN 'advanced'::public.education_level
       WHEN lower(b.name) LIKE '%secondary%' THEN 'secondary'::public.education_level END
FROM public.branches b
WHERE lower(b.name) LIKE '%primary%' OR lower(b.name) LIKE '%advance%' OR lower(b.name) LIKE '%secondary%'
ON CONFLICT (branch_id, level) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.student_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  student_id uuid NOT NULL,
  enrollment_id uuid NOT NULL REFERENCES public.student_enrollments(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL,
  is_compulsory boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','removed')),
  assigned_by_staff_id uuid REFERENCES public.staff_accounts(id) ON DELETE SET NULL,
  removed_by_staff_id uuid REFERENCES public.staff_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  CONSTRAINT student_subjects_branch_school_fk FOREIGN KEY (branch_id,school_id) REFERENCES public.branches(id,school_id) ON DELETE CASCADE,
  CONSTRAINT student_subjects_student_school_fk FOREIGN KEY (student_id,school_id) REFERENCES public.students(id,school_id) ON DELETE CASCADE,
  CONSTRAINT student_subjects_subject_school_fk FOREIGN KEY (subject_id,school_id) REFERENCES public.subjects(id,school_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS student_subjects_active_unique ON public.student_subjects(enrollment_id,subject_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS student_subjects_student_scope_idx ON public.student_subjects(school_id,branch_id,student_id,status);
CREATE INDEX IF NOT EXISTS student_subjects_subject_scope_idx ON public.student_subjects(school_id,branch_id,subject_id,status);

CREATE TABLE IF NOT EXISTS public.student_subject_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  student_id uuid NOT NULL,
  enrollment_id uuid REFERENCES public.student_enrollments(id) ON DELETE SET NULL,
  subject_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('added','removed')),
  source text NOT NULL CHECK (source IN ('base_excel','matrix_excel','optional_excel','manual')),
  changed_by_staff_id uuid REFERENCES public.staff_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_subject_history_branch_school_fk FOREIGN KEY (branch_id,school_id) REFERENCES public.branches(id,school_id) ON DELETE CASCADE,
  CONSTRAINT student_subject_history_student_school_fk FOREIGN KEY (student_id,school_id) REFERENCES public.students(id,school_id) ON DELETE CASCADE,
  CONSTRAINT student_subject_history_subject_school_fk FOREIGN KEY (subject_id,school_id) REFERENCES public.subjects(id,school_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS student_subject_history_student_idx ON public.student_subject_history(school_id,branch_id,student_id,created_at DESC);

ALTER TABLE public.student_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_subject_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_subjects,public.student_subject_history FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.student_subjects,public.student_subject_history TO service_role;


-- Atomic import and controlled optional-subject management.
CREATE OR REPLACE FUNCTION public.register_students_batch_internal(
  p_school_id uuid,p_branch_id uuid,p_staff_id uuid,p_records jsonb,p_source text
) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog,public,private
AS $function$
DECLARE
  v_staff_role text; v_staff_status text; v_branch_level public.education_level;
  v_record jsonb; v_index integer:=0; v_name text; v_gender_text text; v_gender public.person_gender;
  v_class_id uuid; v_class public.classes%ROWTYPE; v_year_id uuid; v_combination_id uuid;
  v_requested_ids uuid[]; v_required_ids uuid[]; v_combo_ids uuid[]; v_all_ids uuid[];
  v_found_count integer; v_seen_keys text[]:=ARRAY[]::text[]; v_seen_key text;
  v_first text; v_last text; v_student_id uuid; v_enrollment_id uuid; v_student_number text;
  v_created jsonb:='[]'::jsonb; v_subject record;
BEGIN
  IF p_source NOT IN ('base_excel','matrix_excel') THEN RAISE EXCEPTION 'Chanzo cha usajili si sahihi.'; END IF;
  IF jsonb_typeof(p_records) IS DISTINCT FROM 'array' OR jsonb_array_length(p_records)<1 OR jsonb_array_length(p_records)>500 THEN
    RAISE EXCEPTION 'Pakia wanafunzi kati ya 1 na 500 kwa mara moja.';
  END IF;
  SELECT role,status INTO v_staff_role,v_staff_status FROM public.staff_accounts
    WHERE id=p_staff_id AND school_id=p_school_id AND branch_id=p_branch_id;
  IF v_staff_role IS DISTINCT FROM 'secretary' OR v_staff_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Akaunti ya Secretary haijaruhusiwa kusajili wanafunzi.';
  END IF;
  SELECT level INTO v_branch_level FROM public.branch_levels
    WHERE school_id=p_school_id AND branch_id=p_branch_id ORDER BY created_at DESC LIMIT 1;
  IF v_branch_level IS NULL THEN RAISE EXCEPTION 'Ngazi ya tawi hili haijawekwa. Wasiliana na msimamizi wa shule.'; END IF;

  FOR v_record IN SELECT value FROM jsonb_array_elements(p_records) AS data(value) LOOP
    v_index:=v_index+1;
    v_name:=regexp_replace(btrim(coalesce(v_record->>'name','')),'\s+',' ','g');
    v_gender_text:=lower(btrim(coalesce(v_record->>'gender','')));
    v_class_id:=nullif(v_record->>'class_id','')::uuid;
    v_combination_id:=nullif(v_record->>'combination_id','')::uuid;
    IF length(v_name)<2 OR length(v_name)>160 THEN RAISE EXCEPTION 'Mstari wa %: jina liwe na herufi 2 hadi 160.',v_index; END IF;
    IF v_gender_text NOT IN ('male','female','other') THEN RAISE EXCEPTION 'Mstari wa %: chagua jinsia sahihi.',v_index; END IF;
    v_gender:=v_gender_text::public.person_gender;
    IF v_class_id IS NULL THEN RAISE EXCEPTION 'Mstari wa %: darasa linahitajika.',v_index; END IF;
    SELECT * INTO v_class FROM public.classes WHERE id=v_class_id AND school_id=p_school_id AND branch_id=p_branch_id;
    IF NOT FOUND OR v_class.level IS DISTINCT FROM v_branch_level THEN
      RAISE EXCEPTION 'Mstari wa %: darasa halipo kwenye ngazi ya tawi lako.',v_index;
    END IF;
    SELECT id INTO v_year_id FROM public.academic_years
      WHERE school_id=p_school_id AND branch_id=p_branch_id
      AND id=coalesce(v_class.academic_year_id,(
        SELECT ay.id FROM public.academic_years ay WHERE ay.school_id=p_school_id AND ay.branch_id=p_branch_id AND ay.is_current
        ORDER BY ay.starts_on DESC NULLS LAST LIMIT 1
      )) LIMIT 1;
    IF v_year_id IS NULL THEN RAISE EXCEPTION 'Mstari wa %: mwaka wa masomo wa sasa haujawekwa kwa darasa hili.',v_index; END IF;

    v_seen_key:=v_class_id::text||':'||lower(v_name);
    IF v_seen_key=ANY(v_seen_keys) THEN RAISE EXCEPTION 'Mstari wa %: jina hili limejirudia kwenye darasa hili ndani ya Excel.',v_index; END IF;
    v_seen_keys:=array_append(v_seen_keys,v_seen_key);
    IF EXISTS (
      SELECT 1 FROM public.student_enrollments e JOIN public.students s ON s.id=e.student_id AND s.school_id=e.school_id
      WHERE e.school_id=p_school_id AND e.branch_id=p_branch_id AND e.class_id=v_class_id
        AND e.academic_year_id=v_year_id AND e.status='active'
        AND lower(regexp_replace(btrim(concat_ws(' ',nullif(s.first_name,''),nullif(s.middle_name,''),nullif(s.last_name,''))),'\s+',' ','g'))=lower(v_name)
    ) THEN RAISE EXCEPTION 'Mstari wa %: mwanafunzi mwenye jina hili tayari yupo kwenye darasa hili.',v_index; END IF;

    v_requested_ids:=ARRAY[]::uuid[];
    IF jsonb_typeof(v_record->'subject_ids')='array' THEN
      SELECT coalesce(array_agg(DISTINCT value::uuid),ARRAY[]::uuid[]) INTO v_requested_ids
      FROM jsonb_array_elements_text(v_record->'subject_ids') AS item(value);
    END IF;
    v_combo_ids:=ARRAY[]::uuid[];
    IF v_class.level='advanced' THEN
      IF v_combination_id IS NULL THEN RAISE EXCEPTION 'Mstari wa %: mwanafunzi wa Advanced lazima apewe Combination.',v_index; END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.class_combinations cc WHERE cc.id=v_combination_id AND cc.class_id=v_class_id
          AND cc.school_id=p_school_id AND cc.branch_id=p_branch_id AND cc.academic_year_id=v_year_id
      ) THEN RAISE EXCEPTION 'Mstari wa %: Combination haipo kwenye darasa na mwaka huu.',v_index; END IF;
      SELECT coalesce(array_agg(cs.subject_id),ARRAY[]::uuid[]) INTO v_combo_ids
      FROM public.combination_subjects cs WHERE cs.combination_id=v_combination_id AND cs.class_id=v_class_id
        AND cs.school_id=p_school_id AND cs.branch_id=p_branch_id AND cs.academic_year_id=v_year_id;
      IF cardinality(v_combo_ids)=0 THEN RAISE EXCEPTION 'Mstari wa %: Combination hii haina masomo yaliyowekwa.',v_index; END IF;
    ELSIF v_combination_id IS NOT NULL THEN RAISE EXCEPTION 'Mstari wa %: Combination hutumika kwa Advanced pekee.',v_index;
    END IF;

    SELECT coalesce(array_agg(s.id),ARRAY[]::uuid[]) INTO v_required_ids
    FROM public.subjects s WHERE s.school_id=p_school_id AND s.branch_id=p_branch_id
      AND s.level=v_class.level AND s.is_offered AND s.is_compulsory AND s.subject_kind='subject';
    SELECT coalesce(array_agg(DISTINCT subject_id),ARRAY[]::uuid[]) INTO v_all_ids
      FROM unnest(v_required_ids||v_combo_ids||v_requested_ids) AS list(subject_id);
    IF cardinality(v_all_ids)=0 THEN RAISE EXCEPTION 'Hakuna masomo yaliyowekwa kwa ngazi hii. Weka masomo ya lazima kwanza.'; END IF;
    SELECT count(DISTINCT s.id) INTO v_found_count FROM public.subjects s
      WHERE s.id=ANY(v_all_ids) AND s.school_id=p_school_id AND s.branch_id=p_branch_id
        AND s.level=v_class.level AND s.is_offered AND s.subject_kind='subject';
    IF v_found_count<>cardinality(v_all_ids) THEN
      RAISE EXCEPTION 'Mstari wa %: kuna somo lisilopatikana, lisilotolewa au lisilo la ngazi hii.',v_index;
    END IF;

    v_first:=split_part(v_name,' ',1);
    v_last:=CASE WHEN position(' ' IN v_name)>0 THEN substring(v_name FROM position(' ' IN v_name)+1) ELSE '' END;
    INSERT INTO public.students(school_id,branch_id,student_number,first_name,middle_name,last_name,gender)
      VALUES(p_school_id,p_branch_id,NULL,v_first,NULL,v_last,v_gender)
      RETURNING id,student_number INTO v_student_id,v_student_number;
    INSERT INTO public.student_enrollments(school_id,branch_id,student_id,class_id,academic_year_id,status,combination_id)
      VALUES(p_school_id,p_branch_id,v_student_id,v_class_id,v_year_id,'active',v_combination_id)
      RETURNING id INTO v_enrollment_id;

    FOR v_subject IN SELECT s.id,(s.is_compulsory OR s.id=ANY(v_combo_ids)) AS is_compulsory
      FROM public.subjects s WHERE s.id=ANY(v_all_ids) AND s.school_id=p_school_id AND s.branch_id=p_branch_id
    LOOP
      INSERT INTO public.student_subjects(school_id,branch_id,student_id,enrollment_id,subject_id,is_compulsory,status,assigned_by_staff_id)
        VALUES(p_school_id,p_branch_id,v_student_id,v_enrollment_id,v_subject.id,v_subject.is_compulsory,'active',p_staff_id);
      INSERT INTO public.student_subject_history(school_id,branch_id,student_id,enrollment_id,subject_id,action,source,changed_by_staff_id)
        VALUES(p_school_id,p_branch_id,v_student_id,v_enrollment_id,v_subject.id,'added',p_source,p_staff_id);
    END LOOP;
    v_created:=v_created||jsonb_build_array(jsonb_build_object('id',v_student_id,'student_number',v_student_number,'name',v_name,'class_id',v_class_id,'subjects_added',cardinality(v_all_ids)));
  END LOOP;
  RETURN jsonb_build_object('created',jsonb_array_length(v_created),'students',v_created);
END;
$function$;

CREATE OR REPLACE FUNCTION public.manage_student_optional_subject_internal(
  p_school_id uuid,p_branch_id uuid,p_staff_id uuid,p_student_id uuid,p_subject_id uuid,p_action text,p_source text DEFAULT 'manual'
) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public,private
AS $function$
DECLARE
  v_staff_role text; v_staff_status text; v_student public.students%ROWTYPE;
  v_enrollment public.student_enrollments%ROWTYPE; v_class_level public.education_level;
  v_subject public.subjects%ROWTYPE; v_is_core boolean; v_assignment public.student_subjects%ROWTYPE;
BEGIN
  IF p_action NOT IN ('add','remove') THEN RAISE EXCEPTION 'Hatua ya somo si sahihi.'; END IF;
  IF p_source NOT IN ('optional_excel','manual') THEN RAISE EXCEPTION 'Chanzo cha mabadiliko si sahihi.'; END IF;
  SELECT role,status INTO v_staff_role,v_staff_status FROM public.staff_accounts
    WHERE id=p_staff_id AND school_id=p_school_id AND branch_id=p_branch_id;
  IF v_staff_role IS DISTINCT FROM 'secretary' OR v_staff_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Akaunti hii hairuhusiwi kubadilisha masomo ya wanafunzi.';
  END IF;
  SELECT * INTO v_student FROM public.students WHERE id=p_student_id AND school_id=p_school_id AND branch_id=p_branch_id AND status='active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Mwanafunzi hayupo au si hai kwenye tawi hili.'; END IF;
  SELECT * INTO v_enrollment FROM public.student_enrollments
    WHERE student_id=p_student_id AND school_id=p_school_id AND branch_id=p_branch_id AND status='active'
    ORDER BY enrolled_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Mwanafunzi hana usajili hai wa darasa.'; END IF;
  SELECT level INTO v_class_level FROM public.classes WHERE id=v_enrollment.class_id AND school_id=p_school_id AND branch_id=p_branch_id;
  SELECT * INTO v_subject FROM public.subjects WHERE id=p_subject_id AND school_id=p_school_id AND branch_id=p_branch_id
    AND is_offered AND subject_kind='subject';
  IF NOT FOUND OR v_subject.level IS DISTINCT FROM v_class_level THEN
    RAISE EXCEPTION 'Somo halipatikani au halilingani na ngazi ya mwanafunzi.';
  END IF;
  v_is_core:=v_subject.is_compulsory OR (
    v_enrollment.combination_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.combination_subjects cs WHERE cs.combination_id=v_enrollment.combination_id
        AND cs.subject_id=p_subject_id AND cs.school_id=p_school_id AND cs.branch_id=p_branch_id
    )
  );
  IF p_action='add' THEN
    IF v_is_core THEN RAISE EXCEPTION 'Hili ni somo la lazima; haliwezi kusimamiwa kama somo la hiari.'; END IF;
    SELECT * INTO v_assignment FROM public.student_subjects WHERE enrollment_id=v_enrollment.id AND subject_id=p_subject_id;
    IF FOUND AND v_assignment.status='active' THEN RAISE EXCEPTION 'Mwanafunzi tayari anasoma somo hili.';
    ELSIF FOUND THEN
      UPDATE public.student_subjects SET status='active',is_compulsory=false,assigned_by_staff_id=p_staff_id,
        removed_by_staff_id=NULL,removed_at=NULL,updated_at=now() WHERE id=v_assignment.id;
    ELSE
      INSERT INTO public.student_subjects(school_id,branch_id,student_id,enrollment_id,subject_id,is_compulsory,status,assigned_by_staff_id)
        VALUES(p_school_id,p_branch_id,p_student_id,v_enrollment.id,p_subject_id,false,'active',p_staff_id);
    END IF;
    INSERT INTO public.student_subject_history(school_id,branch_id,student_id,enrollment_id,subject_id,action,source,changed_by_staff_id)
      VALUES(p_school_id,p_branch_id,p_student_id,v_enrollment.id,p_subject_id,'added',p_source,p_staff_id);
  ELSE
    SELECT * INTO v_assignment FROM public.student_subjects
      WHERE enrollment_id=v_enrollment.id AND subject_id=p_subject_id AND status='active' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Somo hili halipo kwenye masomo ya mwanafunzi.'; END IF;
    IF v_assignment.is_compulsory OR v_is_core THEN RAISE EXCEPTION 'Somo la lazima haliwezi kufutwa.'; END IF;
    UPDATE public.student_subjects SET status='removed',removed_by_staff_id=p_staff_id,removed_at=now(),updated_at=now()
      WHERE id=v_assignment.id;
    INSERT INTO public.student_subject_history(school_id,branch_id,student_id,enrollment_id,subject_id,action,source,changed_by_staff_id)
      VALUES(p_school_id,p_branch_id,p_student_id,v_enrollment.id,p_subject_id,'removed',p_source,p_staff_id);
  END IF;
  RETURN jsonb_build_object('success',true,'action',p_action,'student_id',p_student_id,'subject_id',p_subject_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.register_students_batch_internal(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.manage_student_optional_subject_internal(uuid,uuid,uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_students_batch_internal(uuid,uuid,uuid,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.manage_student_optional_subject_internal(uuid,uuid,uuid,uuid,uuid,text,text) TO service_role;
