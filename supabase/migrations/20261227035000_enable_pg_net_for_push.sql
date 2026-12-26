-- The push trigger calls net.http_post. Ensure Supabase's pg_net extension is
-- installed before the Android push-delivery function is used.
create extension if not exists pg_net with schema extensions;
