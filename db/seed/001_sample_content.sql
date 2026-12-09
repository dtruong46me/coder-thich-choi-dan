-- Sample content from the design canvas. `npm run db:seed` runs this only when the
-- posts table is empty, so it never overwrites real content.

-- ---------------------------------------------------------------- collections
INSERT INTO collections (slug, name, description, icon, visibility, titles_public, position, updated_at) VALUES
  ('programming', 'Programming', 'Rust, TypeScript and what I learn from reading compiler errors.', 'code', 'public', false, 1, '2026-11-18'),
  ('ml-from-scratch', 'Machine learning from scratch', 'Building a neural network from zero with NumPy, pencil and paper.', 'graph', 'public', false, 2, '2026-11-12'),
  ('guitar-for-coders', 'Guitar for coders', 'A fingerstyle course for people who think in loops and functions.', 'music', 'public', false, 3, '2026-11-03'),
  ('diary', 'Diary', 'Short notes after each practice session. Only titles are public.', 'book', 'private', true, 4, '2026-11-19');

INSERT INTO collections (slug, name, icon, visibility, titles_public, parent_id, position)
SELECT '2026', '2026', 'folder', 'private', true, id, 1 FROM collections WHERE slug = 'diary';
INSERT INTO collections (slug, name, icon, visibility, titles_public, parent_id, position)
SELECT 'november', 'November', 'folder', 'private', true, id, 1 FROM collections WHERE slug = '2026';
INSERT INTO collections (slug, name, icon, visibility, titles_public, parent_id, position)
SELECT 'october', 'October', 'folder', 'private', true, id, 2 FROM collections WHERE slug = '2026';

-- ---------------------------------------------------------------- tags
INSERT INTO tags (slug) VALUES
  ('rust'), ('python'), ('deep-learning'), ('guitar'), ('music-theory'),
  ('typescript'), ('practice'), ('from-scratch'), ('tiptap');

-- ---------------------------------------------------------------- posts
-- columns: slug, title, excerpt, body, type, lang, status, visibility, meta_public,
--          collection, cover, published_at, updated_at
CREATE TEMP TABLE seed_posts (
  slug text, title text, excerpt text, body_md text, type text, lang text, status text,
  visibility text, meta_public boolean, collection text, cover_url text, cover_alt text,
  cover_caption text, published_at timestamptz, updated_at timestamptz, versions int
);

INSERT INTO seed_posts VALUES
('hoc-rust-qua-nhung-ban-nhac', 'Học Rust qua những bản nhạc',
 'Ownership giống như một hợp âm: mỗi nốt chỉ thuộc về một ngón tay tại một thời điểm.',
$md$Mỗi tối sau giờ làm, mình ngồi xuống với cây đàn và một cửa sổ terminal. Có một hôm, khi đang cố bấm hợp âm Fmaj7, mình nhận ra borrow checker của Rust đang bắt mình làm đúng điều mà ngón tay trái vẫn làm.

## Ownership giống như một hợp âm

Một ngón tay chỉ đè được một dây tại một thời điểm. Trong Rust, một giá trị chỉ có một `owner`. Khi bạn chuyển giá trị cho hàm khác, ngón tay cũ phải nhấc lên.

```rust chord.rs {6}
fn strum(chord: &Chord) {
    println!("{:?}", chord.notes);
}

let fmaj7 = Chord::new(["F", "A", "C", "E"]);
strum(&fmaj7); // borrow: the finger stays
strum(&fmaj7); // still ours to play again
```

> [!TIP] Thử ngay
> Chạy đoạn code trên với `cargo run`, rồi bỏ dấu `&` ở dòng 6 để xem lỗi E0382.

## Borrowing và lifetimes

Mượn một tham chiếu giống như để ngón út chạm nhẹ vào dây: nó chỉ ở đó trong một khoảng ngắn, và không ai được bấm mạnh dây đó cùng lúc.

> Nếu hai ngón cùng bấm một dây, âm thanh không bao giờ sạch. Nếu hai tham chiếu cùng ghi một vùng nhớ, chương trình cũng vậy.

Lifetime, theo cách này, chỉ là độ ngân của nốt nhạc. Compiler cần biết nốt đó vang bao lâu để không ai chen vào giữa chừng.$md$,
 'article', 'vi', 'published', 'public', false, 'programming', '/images/guitar-keyboard.svg',
 'Cần đàn guitar đặt chéo trên bàn phím cơ dưới ánh đèn bàn ấm', 'Cần đàn và bàn phím, chụp lúc 11 giờ đêm.',
 '2026-11-18 21:40+07', '2026-11-18 21:40+07', 3),

('understanding-neural-networks-from-scratch', 'Understanding neural networks from scratch',
 'Part 3 of the series: backpropagation by hand, then the same thing in forty lines of NumPy.',
 'Part 3 of the series: backpropagation by hand, then the same thing in forty lines of NumPy.',
 'tutorial', 'en', 'published', 'public', false, 'ml-from-scratch', NULL, '', '',
 '2026-11-12 19:30+07', '2026-11-12 19:30+07', 2),

('ba-thang-tap-fingerstyle-moi-toi', 'Ba tháng tập fingerstyle mỗi tối',
 'Mình ghi lại lịch tập, những bài đã bỏ dở và vì sao metronome là người thầy khó tính nhất.',
 'Mình ghi lại lịch tập, những bài đã bỏ dở và vì sao metronome là người thầy khó tính nhất.',
 'essay', 'vi', 'published', 'public', false, 'guitar-for-coders', '/images/fingerstyle.svg', '', '',
 '2026-11-03 21:05+07', '2026-11-03 21:05+07', 1),

('tiptap-chord-chart-extension', 'A tiny Tiptap extension for chord charts',
 'Rendering ChordPro lines inside the editor without breaking Markdown export.',
 'Rendering ChordPro lines inside the editor without breaking Markdown export.',
 'article', 'en', 'published', 'public', false, 'programming', NULL, '', '',
 '2026-10-27 20:00+07', '2026-10-27 20:00+07', 1),

('gradient-descent-by-hand', 'Gradient descent by hand',
 'No autograd, no frameworks. Just a pencil, a loss curve and a lot of patience.',
 'No autograd, no frameworks. Just a pencil, a loss curve and a lot of patience.',
 'tutorial', 'en', 'published', 'public', false, 'ml-from-scratch', NULL, '', '',
 '2026-10-15 18:44+07', '2026-10-15 18:44+07', 4),

('cargo-crates-va-dan-nhac-giao-huong', 'Cargo, crates và dàn nhạc giao hưởng',
 'Mỗi crate là một nhạc công. Cargo là nhạc trưởng biết ai cần lên dây trước.',
 'Mỗi crate là một nhạc công. Cargo là nhạc trưởng biết ai cần lên dây trước.',
 'article', 'vi', 'published', 'public', false, 'programming', NULL, '', '',
 '2026-10-02 20:20+07', '2026-10-02 20:20+07', 1),

('vi-sao-minh-hoc-nhac-ly-o-tuoi-30', 'Vì sao mình học nhạc lý ở tuổi 30',
 'Không phải để thành nghệ sĩ, mà để hiểu vì sao một vòng hợp âm làm mình muốn khóc.',
 'Không phải để thành nghệ sĩ, mà để hiểu vì sao một vòng hợp âm làm mình muốn khóc.',
 'essay', 'vi', 'published', 'public', false, 'guitar-for-coders', NULL, '', '',
 '2026-09-21 21:00+07', '2026-09-21 21:00+07', 1),

('metronome-in-60-lines-of-typescript', 'Typing a metronome in 60 lines of TypeScript',
 'Web Audio scheduling, why setInterval lies, and a tiny lookahead clock.',
 'Web Audio scheduling, why setInterval lies, and a tiny lookahead clock.',
 'tutorial', 'en', 'published', 'public', false, 'programming', '/images/metronome.svg', '', '',
 '2026-09-08 20:00+07', '2026-09-08 20:00+07', 1),

-- drafts, unlisted and archived posts (admin only)
('optimizers-honestly', 'Optimizers, honestly', '', '', 'tutorial', 'en', 'draft', 'private', false,
 'ml-from-scratch', NULL, '', '', NULL, '2026-11-24 08:15+07', 0),
('traits-are-scales', 'Traits are scales you can transpose', '', '', 'article', 'en', 'draft', 'private', false,
 'programming', NULL, '', '', NULL, '2026-11-22 23:02+07', 0),
('tiptap-meetup-demo', 'Chord chart demo for the Tiptap meetup', 'Slides and demo for the Tiptap meetup.',
 'Slides and demo for the Tiptap meetup.', 'note', 'en', 'published', 'unlisted', false, NULL, NULL, '', '',
 '2026-11-06 10:12+07', '2026-11-06 10:12+07', 1),
('neovim-for-rust-2024', 'Setting up Neovim for Rust (2024)', 'My Neovim setup for Rust, as of 2024.',
 'My Neovim setup for Rust, as of 2024.', 'note', 'en', 'archived', 'public', false, 'programming', NULL, '', '',
 '2026-09-30 09:00+07', '2026-09-30 09:00+07', 2),

-- diary: private entries whose titles and dates are public
('a-quiet-november', 'A quiet November', '', 'Private entry.', 'diary', 'en', 'published', 'private', true, 'november', NULL, '', '', '2026-11-19 22:51+07', '2026-11-19 22:51+07', 1),
('dan-lech-day-sau-con-mua', 'Đàn lệch dây sau cơn mưa', '', 'Private entry.', 'diary', 'vi', 'published', 'private', true, 'november', NULL, '', '', '2026-11-14 22:00+07', '2026-11-14 22:00+07', 1),
('first-open-mic-almost', 'First open mic, almost', '', 'Private entry.', 'diary', 'en', 'published', 'private', true, 'november', NULL, '', '', '2026-11-08 22:00+07', '2026-11-08 22:00+07', 1),
('ngon-ut-cuoi-cung-cung-chiu-nghe-loi', 'Ngón út cuối cùng cũng chịu nghe lời', '', 'Private entry.', 'diary', 'vi', 'published', 'private', true, 'november', NULL, '', '', '2026-11-02 22:00+07', '2026-11-02 22:00+07', 1),
('refactor-xong-tap-dan-tiep', 'Refactor xong, tập đàn tiếp', '', 'Private entry.', 'diary', 'vi', 'published', 'private', true, 'october', NULL, '', '', '2026-10-28 22:00+07', '2026-10-28 22:00+07', 1),
('barre-chord-va-su-kien-nhan', 'Barre chord và sự kiên nhẫn', '', 'Private entry.', 'diary', 'vi', 'published', 'private', true, 'october', NULL, '', '', '2026-10-19 22:00+07', '2026-10-19 22:00+07', 1),
('a-song-for-nobody', 'A song for nobody', '', 'Private entry.', 'diary', 'en', 'published', 'private', true, 'october', NULL, '', '', '2026-10-07 22:00+07', '2026-10-07 22:00+07', 1);

INSERT INTO posts (slug, title, excerpt, body_md, cover_url, cover_alt, cover_caption, type, lang, status,
                   visibility, meta_public, collection_id, live_version, published_at, created_at, updated_at)
SELECT s.slug, s.title, s.excerpt, s.body_md, s.cover_url, s.cover_alt, s.cover_caption, s.type, s.lang, s.status,
       s.visibility, s.meta_public, c.id, NULLIF(s.versions, 0), s.published_at,
       coalesce(s.published_at, s.updated_at), s.updated_at
FROM seed_posts s LEFT JOIN collections c ON c.slug = s.collection;

-- one revision per published version (older versions get earlier timestamps)
INSERT INTO post_revisions (post_id, version, title, excerpt, body_md, cover_url, cover_alt, cover_caption, published_at)
SELECT p.id, v, p.title, p.excerpt, p.body_md, p.cover_url, p.cover_alt, p.cover_caption,
       p.published_at - ((s.versions - v) * interval '12 hours')
FROM seed_posts s
JOIN posts p ON p.slug = s.slug
CROSS JOIN LATERAL generate_series(1, s.versions) AS v;

-- The Rust post has an edit in its draft that is not published yet.
UPDATE posts
SET body_md = body_md || E'\n\nPhần sau mình sẽ nói về trait, bằng ví dụ dịch giọng một bài hát.',
    updated_at = '2026-11-24 21:40+07'
WHERE slug = 'hoc-rust-qua-nhung-ban-nhac';

DROP TABLE seed_posts;

-- ---------------------------------------------------------------- post tags
INSERT INTO post_tags (post_id, tag_id)
SELECT p.id, t.id FROM (VALUES
  ('hoc-rust-qua-nhung-ban-nhac', 'rust'), ('hoc-rust-qua-nhung-ban-nhac', 'music-theory'),
  ('understanding-neural-networks-from-scratch', 'python'), ('understanding-neural-networks-from-scratch', 'deep-learning'),
  ('understanding-neural-networks-from-scratch', 'from-scratch'),
  ('ba-thang-tap-fingerstyle-moi-toi', 'guitar'), ('ba-thang-tap-fingerstyle-moi-toi', 'practice'),
  ('tiptap-chord-chart-extension', 'typescript'), ('tiptap-chord-chart-extension', 'tiptap'),
  ('gradient-descent-by-hand', 'python'), ('gradient-descent-by-hand', 'deep-learning'), ('gradient-descent-by-hand', 'from-scratch'),
  ('cargo-crates-va-dan-nhac-giao-huong', 'rust'),
  ('vi-sao-minh-hoc-nhac-ly-o-tuoi-30', 'music-theory'), ('vi-sao-minh-hoc-nhac-ly-o-tuoi-30', 'guitar'),
  ('metronome-in-60-lines-of-typescript', 'typescript'), ('metronome-in-60-lines-of-typescript', 'practice'),
  ('tiptap-meetup-demo', 'tiptap'), ('optimizers-honestly', 'python'), ('traits-are-scales', 'rust')
) AS pt(post_slug, tag_slug)
JOIN posts p ON p.slug = pt.post_slug
JOIN tags t ON t.slug = pt.tag_slug;

-- ---------------------------------------------------------------- comments
INSERT INTO comments (post_id, author_name, body, status, visitor_id, created_at)
SELECT p.id, c.name, c.body, c.status, c.visitor, c.at::timestamptz FROM (VALUES
  ('hoc-rust-qua-nhung-ban-nhac', 'minh.tran', 'Cách so sánh với ngón tay làm mình hiểu lifetime nhanh hơn đọc cả chương sách.', 'approved', '40d19b', '2026-11-18 22:10+07'),
  ('hoc-rust-qua-nhung-ban-nhac', NULL, 'Does the chord analogy still work for Rc and RefCell?', 'approved', '3f9ac1', '2026-11-19 08:30+07'),
  ('hoc-rust-qua-nhung-ban-nhac', NULL, 'Rc giống như nhiều ngón cùng giữ một dây thì phải? Mình vẫn chưa hiểu RefCell lắm.', 'pending', '3f9ac1', '2026-11-24 19:00+07'),
  ('understanding-neural-networks-from-scratch', 'haruka.k', 'The NumPy version finally made the chain rule click for me. Will part 4 cover Adam?', 'pending', 'b20e7d', '2026-11-24 16:00+07'),
  ('ba-thang-tap-fingerstyle-moi-toi', NULL, 'Lúc mới bắt đầu bạn để metronome ở tempo bao nhiêu?', 'pending', '91c402', '2026-11-23 21:00+07'),
  ('gradient-descent-by-hand', NULL, 'cheap guitar strings 70% off visit my shop now', 'pending', 'e7aa5f', '2026-11-23 03:12+07'),
  ('vi-sao-minh-hoc-nhac-ly-o-tuoi-30', NULL, 'Bài này dài quá, không đọc.', 'hidden', '77be10', '2026-11-02 10:00+07'),
  ('cargo-crates-va-dan-nhac-giao-huong', NULL, 'Buy followers fast, link in profile', 'spam', 'e7aa5f', '2026-10-30 04:00+07')
) AS c(post_slug, name, body, status, visitor, at)
JOIN posts p ON p.slug = c.post_slug;

-- the author's reply to minh.tran
INSERT INTO comments (post_id, parent_id, author_name, is_author, body, status, created_at)
SELECT c.post_id, c.id, 'Đình Trường', true,
       'Cảm ơn bạn. Phần sau mình sẽ nói về trait bằng ví dụ dịch giọng.', 'approved', '2026-11-19 07:00+07'
FROM comments c WHERE c.author_name = 'minh.tran';

-- ---------------------------------------------------------------- likes
INSERT INTO likes (post_id, visitor_id)
SELECT p.id, 'seed-' || n FROM posts p CROSS JOIN generate_series(1, 87) AS n
WHERE p.slug = 'hoc-rust-qua-nhung-ban-nhac';

-- ---------------------------------------------------------------- settings
INSERT INTO settings (key, value) VALUES
('site', $json${
  "name": "Coder thích chơi đàn",
  "tagline": "Code by day, chords by night.",
  "description": "Đình Trường's notebook on machine learning, Rust and learning fingerstyle guitar. Written slowly, edited often.",
  "domain": "coderthichchoidan.dev",
  "defaultLang": "en",
  "defaultTheme": "dark",
  "postsPerPage": 10,
  "featuredCollection": "ml-from-scratch"
}$json$),
('profile', $json${
  "author": "Đình Trường",
  "fullName": "Phan Đình Trường",
  "handle": "@Dinh Truong",
  "email": "hello@coderthichchoidan.dev",
  "github": "https://github.com",
  "intro": "I'm a software engineer working on machine learning. I write Rust on weekends and practice fingerstyle guitar every evening, usually once the code finally runs.",
  "bio": "This blog started as a notebook: things I learn, mistakes I make for the third time, and the musical moments that help me understand code better. I write in both Vietnamese and English, depending on the topic and the mood.",
  "facts": [
    {"label": "Based in", "value": "Tokyo, Japan"},
    {"label": "Work", "value": "ML Engineer"},
    {"label": "Guitar", "value": "Yamaha LL16"},
    {"label": "Editor", "value": "Neovim + Zed"}
  ],
  "topics": ["Rust", "Python & NumPy", "Deep learning", "TypeScript", "Tiptap", "Music theory", "Fingerstyle guitar"]
}$json$),
('currently', $json${
  "show": true,
  "items": [
    {"label": "Reading", "value": "Rust for Rustaceans"},
    {"label": "Practicing", "value": "Blackbird, fingerstyle"},
    {"label": "Building", "value": "Tiptap chord-chart extension"}
  ]
}$json$),
('comments', $json${
  "allow": true,
  "anonymous": true,
  "review": true,
  "likes": true
}$json$);
