# Database, sao lưu và đẩy dữ liệu lên server

PostgreSQL 15+ (local dùng PGlite hoặc Docker `postgres:17`). Kết nối bằng `DATABASE_URL` trong `.env.local`.
Mọi script đọc file này: `scripts/db.mjs`, `scripts/local-db.mjs`, `scripts/setup.mjs`.

## Các bảng (`db/migrations/001_init.sql`)

| Bảng | Nội dung |
| --- | --- |
| `posts` | Bản **nháp** đang sửa của mỗi bài + trạng thái (`draft/published/archived`), quyền xem (`public/unlisted/private`), `live_version` |
| `post_revisions` | Mỗi lần Publish thêm một dòng (v1, v2…). Trang public đọc phiên bản `live_version`. |
| `collections` | Cây collection (`parent_id`), `visibility`, `titles_public` (kiểu Diary). Collection `private` thì mọi bài bên trong cũng `private` (trigger, migration 011) |
| `tags`, `post_tags` | Tag và bài ↔ tag |
| `post_types` | Danh sách loại bài; `posts.type` giữ tên loại |
| `comments` | Bình luận, `status` = `pending/approved/hidden/spam`, `parent_id` cho trả lời |
| `likes` | Một like mỗi khách mỗi bài (`visitor_id` là cookie ẩn danh) |
| `settings` | Mỗi nhóm cài đặt là một dòng JSON: `site`, `profile`, `currently`, `comments` |
| `login_codes` | Mã đăng nhập gửi qua email (chỉ lưu dạng băm, tự xoá sau một ngày) |
| `sessions` | Phiên đăng nhập admin (lưu SHA-256 của token) |
| `schema_migrations` | Migration nào đã chạy (script tự tạo) |

Hai view quyết định cái gì public:

- `collection_access`: collection nào là riêng tư, tính cả collection cha.
- `live_posts`: bài đã đăng, lấy nội dung từ phiên bản live, có cột `listed` (hiện trong danh sách) và
  `readable` (mở được bằng link). **Trang public chỉ đọc view này.**

## Đổi cấu trúc bảng

Đừng sửa file migration đã chạy trên server. Thêm file mới, số tăng dần:

```sql
-- db/migrations/002_add_post_views.sql
ALTER TABLE posts ADD COLUMN views integer NOT NULL DEFAULT 0;
```

```bash
npm run db:migrate     # chỉ chạy file chưa chạy, mỗi file trong một transaction
npm run db:status      # ✓ 001_init.sql, ✓ 002_add_post_views.sql
```

## Dữ liệu mẫu

`db/seed/*.sql` chạy theo thứ tự tên file, **chỉ khi bảng `posts` đang trống** (không bao giờ ghi đè bài
thật). Làm lại từ đầu ở máy local: `npm run db:reset -- --yes` (script từ chối reset DB không phải
localhost trừ khi thêm `--allow-remote`).

## Sao lưu, chuyển dữ liệu

```bash
npm run db:export                         # → backups/2026-12-07-14-30.json (mọi bảng)
npm run db:export -- my-backup.json
npm run db:import -- my-backup.json       # vào DB trống
npm run db:import -- my-backup.json --replace   # xoá hết rồi nạp lại
```

File export là JSON thường, đọc được, đưa vào git riêng tư hay ổ đĩa đều được. Nó có cả `sessions`
(token đã băm), nên đừng công khai.

## Đẩy dữ liệu lên database trên server

Ví dụ bạn viết ở máy rồi muốn đưa lên Postgres trên mạng (Neon, Supabase, Railway, VPS…):

```bash
# 1. lấy connection string của DB server, ví dụ Neon:
#    postgresql://user:pass@ep-xxx.ap-southeast-1.aws.neon.tech/notebook?sslmode=require

# 2. đẩy: tự chạy migration trên server rồi chép toàn bộ dữ liệu
npm run db:push -- --to "postgresql://user:pass@host/db?sslmode=require"

# DB server đã có bài → phải nói rõ là ghi đè:
npm run db:push -- --to "postgresql://..." --replace
```

Hoặc đặt `PUSH_DATABASE_URL=...` trong `.env.local` rồi chỉ cần `npm run db:push`.

Chạy migration trực tiếp lên server (khi deploy code có migration mới):

```bash
DATABASE_URL="postgresql://...server..." DATABASE_SSL=true npm run db:migrate
```

Sau khi đẩy dữ liệu, cache của trang public tự hết hạn trong vòng 5 phút (hoặc lưu bất kỳ thứ gì trong admin
để làm mới ngay).

## Cache

- Trang public đọc DB qua `apps/web/lib/data.ts`: mỗi truy vấn được cache (`unstable_cache`) với một tag
  (`posts`, `post:<slug>`, `comments:<slug>`, `collections`, `settings`) và tự hết hạn sau 300 giây
  (`PUBLIC_CACHE_SECONDS` trong `packages/core/src/cache.ts`).
- Admin lưu → `revalidateTag()` → lần xem
  tiếp theo lấy dữ liệu mới.
- Admin không cache gì: luôn đọc thẳng DB.
- Chạy nhiều server cho trang public: cache của Next nằm trong từng server, xem `cacheHandlers` trong tài
  liệu Next.js nếu cần cache dùng chung (Redis…). Với một blog cá nhân, một server là đủ.

## PGlite (`npm run db:local`)

PostgreSQL thật được biên dịch sang WebAssembly, chạy trong Node, lắng nghe `127.0.0.1:5432`, dữ liệu ở
`.data/pglite`. Nhận mọi user/mật khẩu, nên `DATABASE_URL` mặc định trong `.env.example` dùng được luôn.
Chỉ dùng để phát triển; server thật hãy dùng PostgreSQL thường. Muốn xoá sạch: tắt nó và xoá `.data/pglite`.
