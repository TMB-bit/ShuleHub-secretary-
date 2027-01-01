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
