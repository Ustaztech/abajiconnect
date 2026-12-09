ALTER TABLE public.status_updates
  DROP CONSTRAINT status_updates_text_check;

ALTER TABLE public.status_updates
  ADD CONSTRAINT status_updates_text_check
  CHECK (
    length(trim(text)) <= 700
    AND (length(trim(text)) >= 1 OR media_path IS NOT NULL)
  );
