-- Security fixes from the Supabase advisor.
-- handle_new_user only runs as the sign-up trigger: nobody calls it through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- The helper's daily counter is for signed-in readers only (the Edge Function calls it as the reader).
revoke execute on function public.use_reading_helper(int) from anon;
-- Keep extensions out of the API schema. The title index keeps working.
create schema if not exists extensions;
alter extension pg_trgm set schema extensions;
