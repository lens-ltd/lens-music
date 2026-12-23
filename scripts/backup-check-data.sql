-- Made-up music for the monthly backup check, so that the tables are not empty.
WITH w AS (
  INSERT INTO workspaces (name) VALUES ('Backup check') RETURNING id
), r AS (
  INSERT INTO releases (workspace_id, title) SELECT w.id, 'Release ' || n FROM w, generate_series(1, 20) n RETURNING id
)
INSERT INTO tracks (release_id, title, track_number, duration_ms)
SELECT r.id, 'Track ' || n, n, 180000 FROM r, generate_series(1, 5) n;
