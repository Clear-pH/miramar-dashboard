-- Share this Supabase project with the Gracewater dashboard (2026-12-04).
--
-- Gracewater users live in the same auth pool but get NO `profiles` row;
-- membership is a `gracewater_members` row. Mira Mar's middleware refuses a
-- signed-in user without a profile, and the Gracewater app refuses one
-- without a member row, so neither client can open the other's dashboard.
--
-- Also closes two holes that existed before sharing:
--   * "Users can update own profile" had no column limits: any signed-in user
--     could PATCH their own role to 'admin' with the anon key. The app never
--     used it (every profile write goes through the service role).
--   * "Authenticated users can read profiles" let any signed-in user list every
--     profile (emails, roles). The app only ever reads the caller's own row.

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;

CREATE POLICY "Users read own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE TABLE IF NOT EXISTS public.gracewater_members (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      TEXT NOT NULL,
  full_name  TEXT NOT NULL DEFAULT '',
  role       TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.gracewater_members ENABLE ROW LEVEL SECURITY;

-- Members read their own row; every write goes through the service role.
CREATE POLICY "Gracewater members read own row"
  ON public.gracewater_members FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS gracewater_members_updated_at ON public.gracewater_members;
CREATE TRIGGER gracewater_members_updated_at
  BEFORE UPDATE ON public.gracewater_members
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Private bucket for the Gracewater snapshot + rating history (service role only).
INSERT INTO storage.buckets (id, name, public)
VALUES ('gracewater', 'gracewater', false)
ON CONFLICT (id) DO NOTHING;
