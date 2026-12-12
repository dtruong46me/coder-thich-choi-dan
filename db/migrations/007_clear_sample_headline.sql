UPDATE settings
SET value = jsonb_set(value, '{tagline}', '""'::jsonb),
    updated_at = now()
WHERE key = 'site' AND value->>'tagline' = 'Code by day, chords by night.';
