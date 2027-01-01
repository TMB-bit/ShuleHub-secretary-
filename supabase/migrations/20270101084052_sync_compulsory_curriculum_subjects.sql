-- Synchronize compulsory national-curriculum subjects into each school branch.
CREATE OR REPLACE FUNCTION private.sync_required_curriculum_subjects()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $function$
DECLARE v_item record;
BEGIN
  FOR v_item IN
    SELECT id,code,name,level,stream,subject_kind,learning_area
    FROM public.curriculum_subjects
    WHERE level=NEW.level AND stream='general' AND requirement='compulsory'
      AND subject_kind='subject' AND is_active
  LOOP
    UPDATE public.subjects
    SET catalog_subject_id=v_item.id,is_compulsory=true,is_offered=true
    WHERE school_id=NEW.school_id AND branch_id=NEW.branch_id AND level=NEW.level
      AND (catalog_subject_id=v_item.id
        OR (code IS NOT NULL AND lower(code)=lower(v_item.code))
        OR lower(name)=lower(v_item.name));
    IF NOT FOUND THEN
      INSERT INTO public.subjects (
        school_id,branch_id,level,name,code,catalog_subject_id,stream,
        subject_kind,learning_area,is_compulsory,is_offered
      ) VALUES (
        NEW.school_id,NEW.branch_id,v_item.level,v_item.name,v_item.code,v_item.id,
        v_item.stream,v_item.subject_kind,v_item.learning_area,true,true
      )
      ON CONFLICT (branch_id,catalog_subject_id) WHERE catalog_subject_id IS NOT NULL
      DO UPDATE SET is_compulsory=true,is_offered=true;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.sync_required_curriculum_subjects() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS sync_required_curriculum_subjects ON public.branch_levels;
CREATE TRIGGER sync_required_curriculum_subjects
AFTER INSERT OR UPDATE OF level ON public.branch_levels
FOR EACH ROW EXECUTE FUNCTION private.sync_required_curriculum_subjects();
UPDATE public.branch_levels SET level=level;
