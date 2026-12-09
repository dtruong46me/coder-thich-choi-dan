# Coder thích chơi đàn

Blog và nhật ký cá nhân của Đình Trường. Gồm **hai ứng dụng Next.js chạy riêng** dùng chung một
cơ sở dữ liệu PostgreSQL:

| App | Cổng (máy local) | Việc |
| --- | --- | --- |
| `apps/web` | http://localhost:3000 | Trang public: Home, Blog, bài viết, Collections, Diary, About |
| `apps/admin` | http://localhost:3001 | Trang quản trị: Dashboard, Posts + Editor, Collections & tags, Comments, Settings |

Next.js 16 · React 19 · TypeScript · CSS thuần · PostgreSQL (thư viện `pg`).

## Chạy lần đầu

Cần **Node 22.18+**. Không cần Docker.

```bash
npm install
npm run setup     # tạo .env.local
npm run dev       # bật database local (nếu chưa chạy), tạo bảng + dữ liệu mẫu, rồi chạy cả 2 app
```

`npm run dev` tự bật PostgreSQL local (PGlite, dữ liệu ở `.data/pglite`) khi `DATABASE_URL` trỏ vào máy
này mà chưa có gì chạy ở cổng đó. Ctrl+C tắt cả app lẫn database.

- Trang public: http://localhost:3000
- Admin: http://localhost:3001 → bấm **“Continue as hello@coderthichchoidan.dev”** (nút chỉ có ở môi
  trường dev, khi `AUTH_DEV_LOGIN=true`). Khi có key Google thì đăng nhập bằng Google, xem
  [docs/GOOGLE_AUTH.md](docs/GOOGLE_AUTH.md).

Có Docker và muốn dùng PostgreSQL thật: chạy `docker compose up -d` **trước** `npm run dev` (khi cổng 5432
đã có database thì `dev` không bật PGlite nữa).

Chạy riêng từng app: `npm run dev:web` hoặc `npm run dev:admin`.

## Cấu trúc thư mục

```text
apps/
  web/                    trang public (Next.js, cổng 3000)
    app/(site)/           Home, blog, blog/[slug], collections, diary, about
    app/api/              API public: posts, comments, like, revalidate, health
    app/rss.xml/          RSS
    components/           header, search ⌘K, terminal, danh sách bài, like, bình luận…
    lib/data.ts           đọc dữ liệu CÓ CACHE (unstable_cache + tag)
    lib/viewer.ts         ai đang xem: chủ blog (cookie admin) hay khách (cookie ẩn danh)
  admin/                  trang quản trị (Next.js, cổng 3001)
    app/login/            đăng nhập (Google + nút dev)
    app/(panel)/          dashboard, posts, posts/[id] (editor), collections, comments, settings
    app/api/              API quản trị: thêm/sửa/xoá mọi thứ + auth
    components/           sidebar, bảng bài viết, editor Markdown, quản lý collection/tag…
    lib/route.ts          bọc mọi API admin: kiểm tra đăng nhập, chống CSRF, làm mới cache public
packages/
  core/                   code dùng chung phía server (+ vài hàm chạy được trên trình duyệt)
    src/db.ts             kết nối PostgreSQL (pool)
    src/queries/          đọc: public.ts (chỉ dữ liệu đã public), admin.ts (mọi thứ)
    src/mutations/        ghi: public.ts (bình luận, like), admin.ts (bài, collection, tag, comment, settings)
    src/auth/             session (cookie) + Google OAuth
    src/markdown.ts       Markdown → khối nội dung (dùng cho trang bài viết và preview trong editor)
    src/cache.ts          tên cache tag + gọi web /api/revalidate
    src/validate.ts       kiểm tra dữ liệu gửi lên
  ui/                     giao diện dùng chung: màu (tokens), CSS component, Icon, Prose, Menu, toast/confirm
db/
  migrations/             file SQL tạo/đổi bảng, chạy theo thứ tự (001_init.sql…)
  seed/                   dữ liệu mẫu từ bản thiết kế
scripts/
  db.mjs                  migrate / seed / reset / status / export / import / push
  local-db.mjs            PostgreSQL chạy trong máy không cần Docker (PGlite)
  dev.mjs                 chạy 2 app cùng lúc
  setup.mjs               cài đặt lần đầu
  deploy.sh               ví dụ deploy lên VPS
docs/                     GOOGLE_AUTH.md, API.md, DATABASE.md, DEPLOY.md
```

## Lệnh hay dùng

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy web (:3000) + admin (:3001), tự bật database local nếu cần |
| `npm run build` | Build production cả hai app |
| `npm run typecheck` | Kiểm tra TypeScript cả 4 package |
| `npm run db:local` | PostgreSQL trong máy (PGlite), dữ liệu ở `.data/pglite` |
| `npm run db:migrate` | Chạy các file mới trong `db/migrations` |
| `npm run db:seed` | Nạp dữ liệu mẫu (chỉ khi chưa có bài nào) |
| `npm run db:reset -- --yes` | Xoá sạch rồi migrate + seed lại (chỉ cho DB local) |
| `npm run db:status` | Xem migration đã chạy và số dòng mỗi bảng |
| `npm run db:export` | Xuất toàn bộ dữ liệu ra `backups/<thời gian>.json` |
| `npm run db:import -- file.json [--replace]` | Nạp lại một bản export |
| `npm run db:push -- --to <url> [--replace]` | Đẩy dữ liệu từ DB local lên DB server |

Chi tiết database, sao lưu, đẩy dữ liệu lên server: [docs/DATABASE.md](docs/DATABASE.md).

## Public và admin nối với nhau thế nào

1. **Chung database.** Admin ghi, public đọc. Public chỉ đọc qua view `live_posts` (bài đã xuất bản), nên
   bản nháp và bài riêng tư không bao giờ lộ ra.
2. **Cache.** Public cache mọi lần đọc DB (tối đa 5 phút). Mỗi lần admin lưu, admin gọi
   `POST WEB_URL/api/revalidate` (có `REVALIDATE_SECRET`) để public làm mới ngay các trang liên quan.
3. **Đăng nhập dùng chung cookie.** Khi bạn đã đăng nhập admin, trang public hiện thanh “Signed in as…”, nút
   **Edit** trên bài viết, và cho bạn **xem trước bản nháp** ngay tại địa chỉ bài viết. Ở local cookie tự dùng
   chung (cùng `localhost`); khi deploy hai subdomain thì đặt `AUTH_COOKIE_DOMAIN` (xem docs/DEPLOY.md).
4. **Bình luận.** Khách bình luận ở public → vào hàng chờ **Pending** của admin → duyệt thì hiện ra.

## Viết bài

Editor dùng Markdown, có xem trước trực tiếp (Write / Split / Preview), tự lưu 1,5 giây sau khi ngừng gõ,
`Ctrl/⌘ + S` để lưu ngay. Mỗi lần **Publish** tạo một phiên bản (v1, v2…) có thể khôi phục. Sửa bài đã đăng
không ảnh hưởng trang public cho tới khi bấm **Publish changes**.

Cú pháp có thêm: khối code có tên file và dòng tô sáng `` ```rust chord.rs {6} ``, hộp ghi chú
`> [!TIP] Tiêu đề` (hoặc NOTE, WARNING), ảnh `![alt](/images/a.jpg "chú thích")`.

## API

Danh sách đầy đủ, kèm ví dụ: [docs/API.md](docs/API.md). Tóm tắt:

- Public (`:3000`): `GET /api/posts`, `GET /api/posts/:slug`, `GET|POST /api/posts/:slug/comments`,
  `POST /api/posts/:slug/like`, `POST /api/revalidate`, `GET /api/health`, `GET /rss.xml`
- Admin (`:3001`, cần đăng nhập): `/api/posts` (+ `publish`, `status`, `duplicate`, `revisions`, `restore`),
  `/api/collections`, `/api/tags`, `/api/comments` (+ `reply`), `/api/settings`, `/api/stats`, `/api/auth/*`

## Chưa làm

- **Đăng nhập Google** đã code xong nhưng chưa có key: điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` theo
  [docs/GOOGLE_AUTH.md](docs/GOOGLE_AUTH.md). Trước khi deploy phải đặt `AUTH_DEV_LOGIN=false` (bản production
  luôn tắt nút này).
- **Tải ảnh lên** chưa có: ảnh bìa và ảnh trong bài là đường dẫn (`/images/...` trong `apps/web/public` hoặc
  URL `https://`).
- **Giao diện tiếng Việt**: menu ngôn ngữ nhớ lựa chọn EN/VI nhưng chữ giao diện chưa được dịch.
- Ảnh bìa mẫu là hình vẽ tạm (ảnh trong bản thiết kế là file upload của canvas, không tải về được).
