-- Site and author names without Vietnamese accents. Only these exact names change; other text stays as written.
UPDATE settings
SET value = replace(replace(value::text, 'Coder thích chơi đàn', 'Coder thich choi dan'), 'Đình Trường', 'Dinh Truong')::jsonb,
    updated_at = now()
WHERE key IN ('site', 'home', 'profile')
  AND (value::text LIKE '%Coder thích chơi đàn%' OR value::text LIKE '%Đình Trường%');
