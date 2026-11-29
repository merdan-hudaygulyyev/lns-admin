-- Hashed passport prefixes power partial global search without storing plaintext prefixes.
ALTER TABLE members
  ADD COLUMN IF NOT EXISTS passport_prefix_hashes text[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS ix_members_passport_prefix_hashes
  ON members USING gin (passport_prefix_hashes);
