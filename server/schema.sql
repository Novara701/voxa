CREATE TABLE IF NOT EXISTS voxa_users(id bigserial PRIMARY KEY,name text NOT NULL UNIQUE,salt text NOT NULL,digest bytea NOT NULL);
CREATE TABLE IF NOT EXISTS voxa_sessions(token text PRIMARY KEY,owner bigint NOT NULL REFERENCES voxa_users ON DELETE CASCADE,expires timestamptz NOT NULL DEFAULT now()+interval '7 days');
CREATE TABLE IF NOT EXISTS voxa_objects(id uuid PRIMARY KEY,owner bigint NOT NULL REFERENCES voxa_users ON DELETE CASCADE,meta jsonb NOT NULL,status text NOT NULL,created timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS voxa_library ON voxa_objects(owner,created DESC);
CREATE INDEX IF NOT EXISTS voxa_jobs ON voxa_objects(status,created);
