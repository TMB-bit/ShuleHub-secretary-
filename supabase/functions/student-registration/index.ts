
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-staff-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const encoder = new TextEncoder();
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
async function digest(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const clean = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ");
const normalize = (value: string) => clean(value).normalize("NFKC").toLocaleLowerCase("en");
const fullName = (row: any) => [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

async function manageOptional(admin: any, staff: any, studentId: string, subjectId: string, action: "add" | "remove", source: "manual" | "optional_excel") {
  const { data, error } = await admin.rpc("manage_student_optional_subject_internal", {
    p_school_id: staff.school_id,
    p_branch_id: staff.branch_id,
    p_staff_id: staff.id,
    p_student_id: studentId,
    p_subject_id: subjectId,
    p_action: action,
    p_source: source,
  });
  if (error) throw new Error(error.message || "Imeshindikana kubadilisha somo.");
  return data;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method hairuhusiwi." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return json({ error: "Student service haijasanidiwa." }, 500);

  const token = req.headers.get("x-staff-token") ?? "";
  if (token.length < 30 || token.length > 200) return json({ error: "Ingia tena kwenye akaunti ya Secretary." }, 401);

  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: session, error: sessionError } = await admin.from("staff_sessions")
    .select("id,staff_id,expires_at,revoked_at,staff_accounts(id,owner_user_id,school_id,branch_id,role,teacher_id,status,schools(status,trial_ends_at),branches(name))")
    .eq("token_hash", await digest(token)).is("revoked_at", null)
    .gt("expires_at", new Date().toISOString()).maybeSingle();

  const staff = session?.staff_accounts as any;
  if (sessionError || !session || !staff || !["secretary", "teacher"].includes(staff.role) || staff.status !== "active" || (staff.role === "teacher" && !staff.teacher_id)) {
    return json({ error: "Session haipo au akaunti hii si ya Secretary. Ingia tena." }, 401);
  }
  const school = staff.schools as any;
  if (!school || !["active", "trial"].includes(school.status)) {
    return json({ error: "Shule hii imesimamishwa au haijawezeshwa." }, 403);
  }
  if (school.status === "trial" && school.trial_ends_at && new Date(school.trial_ends_at).getTime() <= Date.now()) {
    return json({ error: "Muda wa majaribio wa shule hii umeisha." }, 403);
  }

  const { data: levelRow, error: levelError } = await admin.from("branch_levels")
    .select("level").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).limit(1).maybeSingle();
  if (levelError || !levelRow?.level) return json({ error: "Ngazi ya tawi lako haijawekwa. Wasiliana na msimamizi wa shule." }, 409);
  const level = levelRow.level;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Taarifa zilizotumwa si sahihi." }, 400); }
  const action = clean(body?.action);

  if (action === "bootstrap") {
    const [classes, subjects, years, combinations, combinationSubjects] = await Promise.all([
      admin.from("classes").select("id,name,level,academic_year_id").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).eq("level", level).order("name"),
      admin.from("subjects").select("id,name,code,level,is_compulsory,is_offered,subject_kind").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).eq("level", level).eq("is_offered", true).eq("subject_kind", "subject").order("name"),
      admin.from("academic_years").select("id,name,is_current").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).order("name", { ascending: false }),
      admin.from("class_combinations").select("id,class_id,academic_year_id,name,code").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).order("code"),
      admin.from("combination_subjects").select("combination_id,subject_id,class_id,academic_year_id").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id),
    ]);
    for (const result of [classes, subjects, years, combinations, combinationSubjects]) {
      if (result.error) return json({ error: "Imeshindikana kusoma madarasa na masomo ya tawi hili." }, 500);
    }
    let visibleClasses = classes.data ?? [];
    if (staff.role === "teacher") {
      const { data: assignments, error: assignmentError } = await admin.from("teacher_subjects")
        .select("class_id,subject_id").eq("teacher_id", staff.teacher_id).eq("school_id", staff.school_id).eq("branch_id", staff.branch_id);
      if (assignmentError) return json({ error: "Imeshindikana kuthibitisha madarasa ya mwalimu." }, 500);
      const classIds = new Set((assignments ?? []).map((item: any) => item.class_id));
      visibleClasses = visibleClasses.filter((item: any) => classIds.has(item.id));
      var allowedSubjectIds = [...new Set((assignments ?? []).map((item: any) => item.subject_id).filter(Boolean))];
    }
    return json({
      level,
      branch_name: staff.branches?.name ?? "",
      classes: visibleClasses,
      subjects: subjects.data ?? [],
      years: years.data ?? [],
      combinations: combinations.data ?? [],
      combination_subjects: combinationSubjects.data ?? [],
      allowed_subject_ids: staff.role === "teacher" ? (allowedSubjectIds ?? []) : null,
    });
  }


  if (action === "promotion-bootstrap") {
    const { data: yearRows, error: yearError } = await admin.from("academic_years")
      .select("id,name,starts_on,ends_on,is_current")
      .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id)
      .order("starts_on", { ascending: true, nullsFirst: false });
    if (yearError) return json({ error: "Imeshindikana kusoma miaka ya masomo." }, 500);
    const currentRows = (yearRows ?? []).filter((item: any) => item.is_current);
    if (currentRows.length !== 1) {
      return json({ error: "Weka mwaka mmoja tu kuwa mwaka wa sasa kwenye mipangilio ya shule." }, 409);
    }
    const currentYear = currentRows[0];
    const yearNumber = (item: any) => {
      const fromDate = item?.starts_on ? Number(String(item.starts_on).slice(0, 4)) : 0;
      const fromName = Number((String(item?.name ?? "").match(/[0-9]{4}/) || [])[0] || 0);
      return fromDate || fromName;
    };
    const currentNumber = yearNumber(currentYear);
    const nextYear = (yearRows ?? [])
      .filter((item: any) => item.id !== currentYear.id && yearNumber(item) > currentNumber)
      .sort((a: any, b: any) => yearNumber(a) - yearNumber(b)
        || String(a.starts_on ?? "").localeCompare(String(b.starts_on ?? "")))[0] ?? null;

    let classQuery = admin.from("classes")
      .select("id,name,level,academic_year_id")
      .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).eq("level", level)
      .or("academic_year_id.is.null,academic_year_id.eq." + currentYear.id)
      .order("name");
    const { data: classes, error: classError } = await classQuery;
    if (classError) return json({ error: "Imeshindikana kusoma madarasa ya mwaka wa sasa." }, 500);
    let visibleClasses = classes ?? [];
    if (staff.role === "teacher") {
      const { data: assignments, error: assignmentError } = await admin.from("teacher_subjects")
        .select("class_id").eq("teacher_id", staff.teacher_id)
        .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id);
      if (assignmentError) return json({ error: "Imeshindikana kuthibitisha madarasa ya mwalimu." }, 500);
      const allowed = new Set((assignments ?? []).map((item: any) => item.class_id));
      visibleClasses = visibleClasses.filter((item: any) => allowed.has(item.id));
    }
    return json({
      level,
      branch_name: staff.branches?.name ?? "",
      current_year: currentYear,
      next_year: nextYear,
      classes: visibleClasses,
    });
  }

  if (action === "promotion-students") {
    const classId = clean(body?.class_id);
    if (!classId) return json({ error: "Chagua darasa kwanza." }, 400);
    const { data: currentYear, error: currentYearError } = await admin.from("academic_years")
      .select("id,name,is_current").eq("school_id", staff.school_id)
      .eq("branch_id", staff.branch_id).eq("is_current", true).maybeSingle();
    if (currentYearError || !currentYear) {
      return json({ error: "Mwaka wa sasa wa masomo haujawekwa vizuri." }, 409);
    }
    const { data: sourceClass, error: sourceClassError } = await admin.from("classes")
      .select("id,name,level,academic_year_id").eq("id", classId)
      .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).maybeSingle();
    if (sourceClassError || !sourceClass
      || (sourceClass.academic_year_id && sourceClass.academic_year_id !== currentYear.id)) {
      return json({ error: "Darasa ulilochagua si la mwaka wa sasa." }, 400);
    }
    if (staff.role === "teacher") {
      const { data: assignment } = await admin.from("teacher_subjects").select("class_id")
        .eq("teacher_id", staff.teacher_id).eq("class_id", classId)
        .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).limit(1).maybeSingle();
      if (!assignment) return json({ error: "Huna ruhusa ya kuona wanafunzi wa darasa hili." }, 403);
    }
    const { data: enrollments, error: enrollmentError } = await admin.from("student_enrollments")
      .select("id,student_id").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id)
      .eq("class_id", classId).eq("academic_year_id", currentYear.id).eq("status", "active");
    if (enrollmentError) return json({ error: "Imeshindikana kusoma wanafunzi wa darasa hili." }, 500);
    const studentIds = [...new Set((enrollments ?? []).map((item: any) => item.student_id))];
    if (!studentIds.length) {
      return json({ current_year: currentYear, source_class: sourceClass, students: [] });
    }
    const { data: rows, error: studentsError } = await admin.from("students")
      .select("id,student_number,first_name,middle_name,last_name,gender")
      .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id)
      .eq("status", "active").in("id", studentIds)
      .order("first_name").order("last_name");
    if (studentsError) return json({ error: "Imeshindikana kusoma majina ya wanafunzi." }, 500);
    const enrollmentByStudent = new Map((enrollments ?? []).map((item: any) => [item.student_id, item.id]));
    return json({
      current_year: currentYear,
      source_class: sourceClass,
      students: (rows ?? []).map((student: any) => ({
        id: student.id,
        student_number: student.student_number,
        name: fullName(student),
        gender: student.gender,
        enrollment_id: enrollmentByStudent.get(student.id),
      })),
    });
  }

  if (action === "promote-class") {
    const classId = clean(body?.class_id);
    const repeatIds = Array.isArray(body?.repeat_student_ids)
      ? [...new Set(body.repeat_student_ids.map((id: unknown) => clean(id)).filter(Boolean))]
      : [];
    if (!classId) return json({ error: "Chagua darasa kwanza." }, 400);
    const { data, error } = await admin.rpc("promote_students_batch_internal", {
      p_school_id: staff.school_id,
      p_branch_id: staff.branch_id,
      p_staff_id: staff.id,
      p_source_class_id: classId,
      p_repeat_student_ids: repeatIds,
    });
    if (error) return json({ error: error.message || "Imeshindikana kuvusha wanafunzi." }, 400);
    return json({ success: true, ...data });
  }


  if (action === "manual-register") {
    const record = body?.record ?? {};
    const normalized = {
      name: clean(record?.name),
      gender: clean(record?.gender).toLowerCase(),
      class_id: clean(record?.class_id),
      subject_ids: Array.isArray(record?.subject_ids)
        ? [...new Set(record.subject_ids.map((id: unknown) => clean(id)).filter(Boolean))]
        : [],
      combination_id: clean(record?.combination_id) || null,
    };
    if (!normalized.name || !normalized.class_id || !["male", "female", "other"].includes(normalized.gender)) {
      return json({ error: "Jaza jina, jinsia na darasa la mwanafunzi." }, 400);
    }
    const { data, error } = await admin.rpc("register_students_batch_internal", {
      p_school_id: staff.school_id,
      p_branch_id: staff.branch_id,
      p_staff_id: staff.id,
      p_records: [normalized],
      p_source: "manual",
    });
    if (error) return json({ error: error.message || "Usajili wa mwanafunzi haujakamilika." }, 400);
    return json({ success: true, ...data });
  }

  if (action === "base-import" || action === "matrix-import") {
    const records = body?.records;
    if (!Array.isArray(records) || records.length < 1 || records.length > 500) {
      return json({ error: "Pakia wanafunzi kati ya 1 na 500 kwa mara moja." }, 400);
    }
    const normalized = records.map((record: any) => ({
      name: clean(record?.name),
      gender: clean(record?.gender).toLowerCase(),
      class_id: clean(record?.class_id),
      subject_ids: Array.isArray(record?.subject_ids) ? [...new Set(record.subject_ids.map((id: unknown) => clean(id)).filter(Boolean))] : [],
      combination_id: clean(record?.combination_id) || null,
    }));
    const { data, error } = await admin.rpc("register_students_batch_internal", {
      p_school_id: staff.school_id,
      p_branch_id: staff.branch_id,
      p_staff_id: staff.id,
      p_records: normalized,
      p_source: action === "base-import" ? "base_excel" : "matrix_excel",
    });
    if (error) return json({ error: error.message || "Usajili haujakamilika. Hakuna mwanafunzi aliyehifadhiwa." }, 400);
    return json({ success: true, ...data });
  }

  if (action === "search-students") {
    const term = clean(body?.query);
    if (term.length < 2) return json({ students: [] });
    const safeTerm = term.replace(/[,%()\\]/g, " ").trim();
    if (safeTerm.length < 2) return json({ students: [] });
    const firstToken = safeTerm.split(/\s+/)[0];
    const pattern = "%" + firstToken + "%";

    let allowedClassIds: string[] | null = null;
    if (staff.role === "teacher") {
      const { data: assignments, error: assignmentError } = await admin.from("teacher_subjects")
        .select("class_id").eq("teacher_id", staff.teacher_id)
        .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id);
      if (assignmentError) return json({ error: "Imeshindikana kuthibitisha madarasa ya mwalimu." }, 500);
      allowedClassIds = [...new Set((assignments ?? []).map((item: any) => item.class_id).filter(Boolean))];
      if (!allowedClassIds.length) return json({ students: [] });
    }

    const { data: rows, error } = await admin.from("students")
      .select("id,student_number,first_name,middle_name,last_name,gender")
      .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).eq("status", "active")
      .or("first_name.ilike." + pattern + ",middle_name.ilike." + pattern + ",last_name.ilike." + pattern)
      .order("first_name").limit(100);
    if (error) return json({ error: "Imeshindikana kutafuta wanafunzi." }, 500);
    if (!rows?.length) return json({ students: [] });

    let enrollmentQuery = admin.from("student_enrollments")
      .select("id,student_id,class_id,academic_year_id,combination_id,enrolled_at")
      .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).eq("status", "active")
      .in("student_id", rows.map((row: any) => row.id))
      .order("enrolled_at", { ascending: false });
    if (allowedClassIds) enrollmentQuery = enrollmentQuery.in("class_id", allowedClassIds);
    const { data: enrollments, error: enrollmentError } = await enrollmentQuery;
    if (enrollmentError) return json({ error: "Imeshindikana kusoma madarasa ya wanafunzi." }, 500);

    const enrollmentRows = enrollments ?? [];
    const visibleStudentIds = new Set(enrollmentRows.map((row: any) => row.student_id));
    const visibleRows = rows.filter((row: any) => visibleStudentIds.has(row.id)
      && normalize(fullName(row)).includes(normalize(safeTerm)));
    if (!visibleRows.length) return json({ students: [] });
    const enrollmentIds = enrollmentRows.map((row: any) => row.id);
    const classIds = [...new Set(enrollmentRows.map((row: any) => row.class_id))];
    const { data: classRows } = classIds.length
      ? await admin.from("classes").select("id,name,level").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).in("id", classIds)
      : { data: [] };
    const { data: assignments, error: assignmentError } = enrollmentIds.length
      ? await admin.from("student_subjects").select("id,student_id,enrollment_id,subject_id,is_compulsory,status")
          .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).in("enrollment_id", enrollmentIds).eq("status", "active")
      : { data: [], error: null };
    if (assignmentError) return json({ error: "Imeshindikana kusoma masomo ya wanafunzi." }, 500);
    const subjectIds = [...new Set((assignments ?? []).map((row: any) => row.subject_id))];
    const { data: subjectRows } = subjectIds.length
      ? await admin.from("subjects").select("id,name,code").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).in("id", subjectIds)
      : { data: [] };
    const classMap = new Map((classRows ?? []).map((row: any) => [row.id, row]));
    const subjectMap = new Map((subjectRows ?? []).map((row: any) => [row.id, row]));
    const enrollmentByStudent = new Map<string, any>();
    for (const enrollment of enrollmentRows) {
      if (!enrollmentByStudent.has(enrollment.student_id)) enrollmentByStudent.set(enrollment.student_id, enrollment);
    }
    return json({
      students: visibleRows.map((student: any) => {
        const enrollment = enrollmentByStudent.get(student.id);
        const classRow = enrollment ? classMap.get(enrollment.class_id) : null;
        const subjectList = (assignments ?? []).filter((item: any) => item.enrollment_id === enrollment?.id)
          .map((item: any) => ({ ...subjectMap.get(item.subject_id), assignment_id: item.id, is_compulsory: item.is_compulsory }));
        return {
          id: student.id,
          student_number: student.student_number,
          name: fullName(student),
          gender: student.gender,
          class_id: enrollment?.class_id ?? null,
          combination_id: enrollment?.combination_id ?? null,
          class_name: classRow?.name ?? "",
          subjects: subjectList,
        };
      }).filter((student: any) => student.class_id),
    });
  }

  if (action === "manage-subject") {
    const studentId = clean(body?.student_id);
    const subjectId = clean(body?.subject_id);
    const operation = body?.operation === "remove" ? "remove" : "add";
    if (!studentId || !subjectId) return json({ error: "Mwanafunzi na somo vinahitajika." }, 400);
    try {
      const result = await manageOptional(admin, staff, studentId, subjectId, operation, "manual");
      return json({ success: true, result });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Imeshindikana kubadilisha somo." }, 400);
    }
  }

  if (action === "optional-import") {
    const subjectId = clean(body?.subject_id);
    const names = Array.isArray(body?.names) ? body.names.map(clean).filter(Boolean) : [];
    if (!subjectId || names.length < 1 || names.length > 500) return json({ error: "Chagua somo na pakia majina 1 hadi 500." }, 400);

    const { data: subject, error: subjectError } = await admin.from("subjects")
      .select("id,name,is_compulsory,is_offered,level")
      .eq("id", subjectId).eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).maybeSingle();
    if (subjectError || !subject || !subject.is_offered) return json({ error: "Somo halipatikani kwenye tawi hili." }, 400);
    if (subject.is_compulsory) return json({ error: "Hili ni somo la lazima; halihitaji kupakiwa kama la hiari." }, 400);

    const outcomes: any[] = [];
    for (const name of names) {
      const firstToken = clean(name.split(/\s+/)[0]);
      const { data: candidates, error: candidateError } = await admin.from("students")
        .select("id,first_name,middle_name,last_name")
        .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).eq("status", "active")
        .ilike("first_name", firstToken).limit(1000);
      if (candidateError) {
        outcomes.push({ name, status: "error", message: "Imeshindikana kutafuta jina hili." });
        continue;
      }
      const matches = (candidates ?? []).filter((student: any) => normalize(fullName(student)) === normalize(name));
      const ids = [...new Set(matches.map((student: any) => student.id))];
      if (ids.length !== 1) {
        outcomes.push({ name, status: "error", message: ids.length
          ? "Jina hili linafanana na wanafunzi zaidi ya mmoja."
          : "Mwanafunzi hakupatikana kwenye tawi hili." });
        continue;
      }
      try {
        await manageOptional(admin, staff, ids[0], subjectId, "add", "optional_excel");
        outcomes.push({ name, status: "added", message: "Somo limeongezwa." });
      } catch (error) {
        outcomes.push({ name, status: "error", message: error instanceof Error ? error.message : "Imeshindikana kuongeza somo." });
      }
    }
    return json({
      success: true,
      subject: subject.name,
      added: outcomes.filter((item) => item.status === "added").length,
      failed: outcomes.filter((item) => item.status === "error").length,
      outcomes,
    });
  }

  if (action === "history") {
    const studentId = clean(body?.student_id);
    if (!studentId) return json({ error: "Chagua mwanafunzi kwanza." }, 400);
    if (staff.role === "teacher") {
      const { data: assignments, error: assignmentError } = await admin.from("teacher_subjects")
        .select("class_id").eq("teacher_id", staff.teacher_id).eq("school_id", staff.school_id).eq("branch_id", staff.branch_id);
      if (assignmentError) return json({ error: "Imeshindikana kuthibitisha madarasa ya mwalimu." }, 500);
      const classIds = [...new Set((assignments ?? []).map((item: any) => item.class_id).filter(Boolean))];
      const { data: enrollment } = classIds.length
        ? await admin.from("student_enrollments").select("id")
            .eq("student_id", studentId).eq("school_id", staff.school_id).eq("branch_id", staff.branch_id)
            .eq("status", "active").in("class_id", classIds).maybeSingle()
        : { data: null };
      if (!enrollment) return json({ error: "Huna ruhusa ya kuona historia ya mwanafunzi huyu." }, 403);
    }
    const { data: history, error: historyError } = await admin.from("student_subject_history")
      .select("id,subject_id,action,source,created_at,changed_by_staff_id")
      .eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).eq("student_id", studentId)
      .order("created_at", { ascending: false }).limit(100);
    if (historyError) return json({ error: "Imeshindikana kusoma historia ya masomo." }, 500);
    const subjectIds = [...new Set((history ?? []).map((item: any) => item.subject_id))];
    const actorIds = [...new Set((history ?? []).map((item: any) => item.changed_by_staff_id).filter(Boolean))];
    const [subjects, actors] = await Promise.all([
      subjectIds.length ? admin.from("subjects").select("id,name,code").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).in("id", subjectIds) : { data: [] },
      actorIds.length ? admin.from("staff_accounts").select("id,display_name").eq("school_id", staff.school_id).eq("branch_id", staff.branch_id).in("id", actorIds) : { data: [] },
    ]);
    const subjectMap = new Map((subjects.data ?? []).map((item: any) => [item.id, item]));
    const actorMap = new Map((actors.data ?? []).map((item: any) => [item.id, item]));
    return json({
      history: (history ?? []).map((item: any) => ({
        ...item,
        subject: subjectMap.get(item.subject_id) ?? null,
        actor: actorMap.get(item.changed_by_staff_id)?.display_name ?? "Mtumishi",
      })),
    });
  }

  return json({ error: "Ombi halijatambuliwa." }, 400);
});
