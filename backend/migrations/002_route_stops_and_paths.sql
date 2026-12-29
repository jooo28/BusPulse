-- Stops become rows, so each keeps its ID when the route is edited or reordered.
CREATE TABLE route_stops (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  route_id    TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  -- 1 is the starting point; the highest number is the destination.
  position    INTEGER NOT NULL CHECK (position >= 1),
  name        TEXT NOT NULL,
  name_bn     TEXT,
  lat         DOUBLE PRECISION CHECK (lat BETWEEN -90 AND 90),
  lng         DOUBLE PRECISION CHECK (lng BETWEEN -180 AND 180),
  -- Distance along routes.path from its start; null when there is no road path.
  path_metres DOUBLE PRECISION,
  CHECK ((lat IS NULL) = (lng IS NULL)),
  UNIQUE (route_id, position) DEFERRABLE INITIALLY DEFERRED
);

INSERT INTO route_stops (route_id, position, name, name_bn, lat, lng)
SELECT r.id, item.position, item.stop->>'name', item.stop->>'nameBn',
  (item.stop->>'lat')::double precision, (item.stop->>'lng')::double precision
FROM routes r CROSS JOIN LATERAL jsonb_array_elements(r.stops) WITH ORDINALITY AS item(stop, position);

ALTER TABLE routes DROP COLUMN stops;
-- Road geometry from the routing engine as [[lat, lng], ...]. Null means unknown:
-- the map then shows the stops alone, never straight lines between them.
ALTER TABLE routes ADD COLUMN path JSONB;

-- Which way a bus is travelling: 1 in stop order, -1 on the way back, null until it has moved.
ALTER TABLE buses ADD COLUMN route_direction SMALLINT CHECK (route_direction IN (1, -1));
ALTER TABLE buses ADD COLUMN route_anchor_metres DOUBLE PRECISION;
