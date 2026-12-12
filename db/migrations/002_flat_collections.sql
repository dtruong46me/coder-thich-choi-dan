-- Carry inherited privacy over before removing collection parents.
UPDATE collections c
SET visibility = 'private'
FROM collection_access ca
WHERE ca.id = c.id AND ca.private AND c.visibility = 'public';

WITH ordered AS (
  SELECT id, row_number() OVER (ORDER BY (parent_id IS NOT NULL), position, name, id) AS position
  FROM collections
)
UPDATE collections c SET position = ordered.position
FROM ordered WHERE ordered.id = c.id;

CREATE OR REPLACE VIEW collection_access AS
SELECT id, visibility = 'private' AS private, titles_public FROM collections;

ALTER TABLE collections DROP COLUMN parent_id;
