ALTER TABLE public.users
    ADD COLUMN pending_phone varchar(20),
    ADD COLUMN phone_change_token_hash text,
    ADD COLUMN phone_change_token_expires_at timestamptz;
