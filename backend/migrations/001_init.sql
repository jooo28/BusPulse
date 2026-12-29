CREATE TABLE routes (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  name_bn     TEXT,
  origin      TEXT NOT NULL,
  destination TEXT NOT NULL,
  -- Ordered list of { name, nameBn?, lat?, lng? }; validated by the API.
  stops       JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE buses (
  id               TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name             TEXT NOT NULL,
  plate            TEXT,
  -- Other names passengers type in Messenger.
  aliases          TEXT[] NOT NULL DEFAULT '{}',
  route_id         TEXT REFERENCES routes(id) ON DELETE SET NULL,
  tracking_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  -- SHA-256 of a random 192-bit key. The key itself is never stored.
  device_key_hash  TEXT NOT NULL UNIQUE,
  device_key_hint  TEXT NOT NULL,
  last_lat         DOUBLE PRECISION CHECK (last_lat BETWEEN -90 AND 90),
  last_lng         DOUBLE PRECISION CHECK (last_lng BETWEEN -180 AND 180),
  last_speed_kmh   DOUBLE PRECISION,
  last_heading     DOUBLE PRECISION,
  last_accuracy_m  DOUBLE PRECISION,
  last_battery     DOUBLE PRECISION,
  last_recorded_at TIMESTAMPTZ,
  last_received_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX buses_route_id_idx ON buses (route_id);

CREATE TABLE positions (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bus_id      TEXT NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
  lat         DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng         DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  speed_kmh   DOUBLE PRECISION,
  heading     DOUBLE PRECISION,
  accuracy_m  DOUBLE PRECISION,
  recorded_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- GPSLogger resends a fix when it did not see our response.
  UNIQUE (bus_id, recorded_at)
);
CREATE INDEX positions_recorded_at_idx ON positions (recorded_at DESC);

CREATE TABLE place_cache (
  cell       TEXT NOT NULL,
  lang       TEXT NOT NULL,
  name       TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (cell, lang)
);

CREATE TABLE admin_sessions (
  token_hash     TEXT PRIMARY KEY,
  username       TEXT NOT NULL,
  -- Changes with the admin password, so changing it signs everyone out.
  credential_tag TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at     TIMESTAMPTZ NOT NULL
);
