# Coder thích chơi đàn

Blog và nhật ký cá nhân của Đình Trường. Gồm **một ứng dụng Next.js** dùng một
cơ sở dữ liệu PostgreSQL:

| App | Cổng (máy local) | Việc |
| --- | --- | --- |
| `apps/web` | http://localhost:3000 | Trang public: Home, Blog, bài viết, Collections, Diary, About |
| `apps/web/app/admin` | http://localhost:3000/admin | Trang quản trị: Dashboard, Posts + Editor, Collections & tags, Comments, Settings |

Next.js 16 · React 19 · TypeScript · CSS thuần · PostgreSQL (thư viện `pg`).

## Chạy lần đầu

Cần **Node 22.18+**. Không cần Docker.

```bash
npm install
npm run setup     # tạo .env.local
npm run dev       # bật database local (nếu chưa chạy), tạo bảng + dữ liệu mẫu, rồi chạy Next.js
```

`npm run dev` tự bật PostgreSQL local (PGlite, dữ liệu ở `.data/pglite`) khi `DATABASE_URL` trỏ vào máy
này mà chưa có gì chạy ở cổng đó. Ctrl+C tắt cả app lẫn database.

- Trang public: http://localhost:3000
- Admin: http://localhost:3000/admin → bấm **“Continue as hello@coderthichchoidan.dev”** (nút chỉ có ở môi
  trường dev, khi `AUTH_DEV_LOGIN=true`). Khi có key Google thì đăng nhập bằng Google, xem
  [docs/GOOGLE_AUTH.md](docs/GOOGLE_AUTH.md).

Có Docker và muốn dùng PostgreSQL thật: chạy `docker compose up -d` **trước** `npm run dev` (khi cổng 5432
đã có database thì `dev` không bật PGlite nữa).



## Cấu trúc thư mục

```text
apps/
  web/                    trang public (Next.js, cổng 3000)
    app/(public)/(site)/           Home, blog, blog/[slug], collections, diary, about
    app/api/              API public: posts, revalidate, health
    app/rss.xml/          RSS
    components/           header, search ⌘K, terminal, danh sách bài…
    lib/data.ts           đọc dữ liệu CÓ CACHE (unstable_cache + tag)
    lib/viewer.ts         ai đang xem: chủ blog (cookie admin) hay khách (cookie ẩn danh)

    app/admin/login/            đăng nhập (Google, mã qua email, nút dev)
    app/admin/(panel)/          dashboard, posts, posts/[id] (editor), collections, comments, settings
    app/api/admin/        API quản trị: thêm/sửa/xoá mọi thứ + auth
    components/           sidebar, bảng bài viết, editor Markdown, quản lý collection/tag…
    admin/lib/route.ts          bọc mọi API admin: kiểm tra đăng nhập, chống CSRF, làm mới cache public
packages/
  core/                   code dùng chung phía server (+ vài hàm chạy được trên trình duyệt)
    src/db.ts             kết nối PostgreSQL (pool)
    src/queries/          đọc: public.ts (chỉ dữ liệu đã public), admin.ts (mọi thứ)
    src/mutations/        admin.ts (bài, collection, tag, comment, settings)
    src/auth/             session (cookie), Google OAuth, mã qua email
    src/markdown.ts       Markdown → khối nội dung (dùng cho trang bài viết và preview trong editor)
    src/cache.ts          tên cache tag
    src/validate.ts       kiểm tra dữ liệu gửi lên
  ui/                     giao diện dùng chung: màu (tokens), CSS component, Icon, Prose, Menu, toast/confirm
db/
  migrations/             file SQL tạo/đổi bảng, chạy theo thứ tự (001_init.sql…)
  seed/                   dữ liệu mẫu từ bản thiết kế
scripts/
  db.mjs                  migrate / seed / reset / status / export / import / push
  local-db.mjs            PostgreSQL chạy trong máy không cần Docker (PGlite)
  dev.mjs                 chạy Next.js
  setup.mjs               cài đặt lần đầu
  deploy.sh               ví dụ deploy lên VPS
docs/                     GOOGLE_AUTH.md, EMAIL_LOGIN.md, API.md, DATABASE.md, DEPLOY.md
```

## Lệnh hay dùng

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy web (:3000) + admin (/admin), tự bật database local nếu cần |
| `npm run build` | Build production cho cả web và admin |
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
2. **Cache.** Public cache mọi lần đọc DB (tối đa 5 phút). Mỗi lần admin lưu, Next.js gọi revalidateTag cho các trang liên quan.
3. **Đăng nhập dùng chung cookie.** Khi bạn đã đăng nhập admin, trang public hiện thanh “Signed in as…”, nút
   **Edit** trên bài viết, và cho bạn **xem trước bản nháp** ngay tại địa chỉ bài viết. Để trống AUTH_COOKIE_DOMAIN.
4. **Dữ liệu cũ.** Admin vẫn xem được bình luận cũ. Trang công khai đã bỏ bình luận và lượt thích.

## Viết bài

Editor mở ở chế độ khối (**Editor**). Gõ `/` hoặc bấm **+** bên trái dòng để chèn khối, kéo nút chấm để đổi chỗ,
bấm nút đó để đổi kiểu, nhân bản hoặc xoá. Bôi đen chữ để in đậm, tô nền, đổi màu, gắn link hoặc furigana.
Bấm vào sơ đồ, biểu đồ hay công thức để sửa nội dung. Bài vẫn được lưu bằng Markdown; các tab
**Markdown**, **Split** và **Preview** cho sửa trực tiếp mã nguồn.

Ở tab Markdown, chọn **Image → Paste link** để chèn URL ảnh hoặc **Upload** để chọn file.
Có thể kéo thả hoặc dán ảnh vào vùng viết. Chọn ảnh, nhập mô tả và chú thích, kiểm tra bản xem trước rồi bấm **Insert image**.
Để sửa ảnh đã chèn, đặt con trỏ trên dòng Markdown của ảnh và bấm **Image**.

Chọn Public, Unlisted hoặc Private rồi bấm **Post** để đăng ngay. Mũi tên cạnh Post mở **Save draft**.
Tài khoản chỉ có quyền viết sẽ thấy nút lưu nháp. Phím tắt Ctrl/⌘ + S cũng lưu nháp.

Editor tự lưu lên PostgreSQL sau 1,5 giây ngừng sửa khi metadata hợp lệ. Chờ **Saved**, sau đó mở
cùng bài trong Admin → Posts trên thiết bị khác. Khi quay lại tab cũ, editor tải bản mới nếu tab
không có thay đổi chưa lưu. Nếu hai máy sửa cùng lúc, chép lại phần đang sửa trước khi tải lại khi gặp lỗi xung đột.

**Publish changes** thay nội dung đang hiển thị bằng bản mới. Quyền xem, slug, bộ sưu tập và thẻ
của bài đã đăng có hiệu lực khi lưu. Xem [cách bật upload ảnh](docs/DEPLOY.md#ảnh-bài-viết).

### Cú pháp thêm

| Muốn có | Cách viết |
|---|---|
| Tô nền vàng | `==chữ==` |
| Màu chữ, nền, gạch chân | `[chữ]{red}`, `[chữ]{bg-blue}`, `[chữ]{red bg-yellow u}` |
| Furigana | `{漢字\|かんじ}`, hoặc theo từng chữ `{漢字\|かん\|じ}` |
| Hộp ghi chú | `> [!NOTE] Tiêu đề`, dòng sau `> nội dung`. Có NOTE, TIP, IMPORTANT, WARNING, CAUTION |
| Code có tên file, tô dòng | ` ```rust chord.rs {6} ` |
| Sơ đồ Mermaid, công thức | khối ` ```mermaid `, khối `$$` |
| Nhúng video, nhạc | `@[tiêu đề](https://youtu.be/…)` trên một dòng riêng |
| Mở rộng, tab, cột | `:::details Tiêu đề`, `:::tabs` + `::tab Tên`, `:::columns` + `::column`, kết thúc bằng `:::` |

- Cỡ và căn ảnh: `![mô tả](url "chú thích"){width=50% align=left}`. Cỡ 25%, 50%, 75%; căn left hoặc right, bỏ trống là giữa.
- Màu chữ: red, orange, gold, green, blue, purple, gray. Màu nền (`bg-`): blue, green, pink, purple. Nền vàng dùng `==`.
- Khối trực quan: ` ```block:<loại> `, mỗi dòng một mục, các cột cách nhau bằng `|`. Loại: `tree`, `steps`, `roadmap`, `icons`, `tiles`, `rows`, `levels`,
  `numbers`, `stats`, `cards`, `media`, `donut`, `bars`. Trong `tree`, thụt dòng là cấp con. `# Tên` tạo tab.
  `icons` và `tiles`: `icon | tiêu đề | mô tả | chữ nhỏ | màu`, tên icon có trong `PANEL_ICONS` (`packages/core/src/panels.ts`).

`npm test` kiểm tra Markdown không đổi khi đi qua editor, và terminal ở trang chủ in đúng như Python thật.

### Terminal ở trang chủ

File ảo nằm trong `apps/web/lib/shell-files.ts`, các lệnh trong `apps/web/lib/shell.ts`. `python -m main` lấy thông tin từ
Admin → Settings (tên, Intro, Bio, Facts, Topics, link, Currently). Fact hoặc mục Currently có nhãn **Project** hoặc **Building** hiện ở phần Projects.

## API

Danh sách đầy đủ, kèm ví dụ: [docs/API.md](docs/API.md). Tóm tắt:

- Public (`:3000`): `GET /api/posts`, `GET /api/posts/:slug`, `POST /api/revalidate`, `GET /api/health`, `GET /rss.xml`
- Admin (`/admin`, cần đăng nhập): `/api/admin/posts` (+ `publish`, `status`, `duplicate`),
  `/api/admin/collections`, `/api/admin/tags`, `/api/admin/comments` (+ `reply`), `/api/admin/settings`, `/api/admin/stats`, `/api/admin/auth/*`

## Chưa làm

- **Đăng nhập Google** đã code xong nhưng chưa có key: điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` theo
  [docs/GOOGLE_AUTH.md](docs/GOOGLE_AUTH.md). Trước khi deploy phải đặt `AUTH_DEV_LOGIN=false` (bản production
  luôn tắt nút này).
- **Giao diện tiếng Việt**: menu ngôn ngữ nhớ lựa chọn EN/VI nhưng chữ giao diện chưa được dịch.
- Ảnh bìa mẫu là hình vẽ tạm (ảnh trong bản thiết kế là file upload của canvas, không tải về được).
