# API

Mọi API trả về JSON. Lỗi luôn có dạng `{ "error": "thông báo" }` với mã HTTP phù hợp:
`400` dữ liệu sai · `401` chưa đăng nhập · `403` bị chặn (khác origin, tắt tính năng) · `404` không có ·
`409` trùng slug / bị sửa ở nơi khác · `429` gửi quá nhanh · `500` lỗi server.

Các request ghi (POST/PATCH/DELETE) phải đến từ chính trang đó (kiểm tra header `Origin`), nên gọi từ
trình duyệt trên trang admin/public thì chạy, còn trang web lạ thì bị chặn.

## Public, `apps/web` (http://localhost:3000)

| Method | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/posts?tag=&collection=&q=` | Bài đã public, mới nhất trước. `q` tìm không dấu. |
| GET | `/api/posts/:slug` | Một bài (public hoặc unlisted), kèm `bodyMd` |
| GET | `/api/posts/:slug/comments` | Bình luận đã duyệt |
| POST | `/api/posts/:slug/comments` | `{ "name": "minh" \| null, "body": "..." }` → `{ id, status: "pending" \| "approved" }`. Tối đa 5 lần/phút. |
| POST | `/api/posts/:slug/like` | Bật/tắt like cho khách này (cookie `ctcd_vid`) → `{ liked, count }` |
| POST | `/api/revalidate` | `Authorization: Bearer <REVALIDATE_SECRET>`, `{ "tags": ["posts"] }`. Admin gọi sau mỗi lần lưu. |
| GET | `/api/health` | `200 { ok: true }` khi kết nối được DB |
| GET | `/rss.xml` | RSS 30 bài mới nhất |

```bash
curl "http://localhost:3000/api/posts?tag=rust"
```

## Admin, `apps/admin` (http://localhost:3001)

Cần cookie phiên `ctcd_session` (đăng nhập ở `/login`). Sau mỗi thay đổi, admin tự làm mới cache của trang
public.

### Bài viết

| Method | Đường dẫn | Body / kết quả |
| --- | --- | --- |
| GET | `/api/posts` | `{ posts: AdminPost[] }` (cả nháp, riêng tư; không kèm nội dung) |
| POST | `/api/posts` | `{ title, slug?, excerpt?, bodyMd?, type?, lang?, visibility?, collectionId?, tags? }` → `201 { id, slug }` (tạo bản nháp) |
| GET | `/api/posts/:id` | `{ post }` kèm `bodyMd` của bản nháp |
| PATCH | `/api/posts/:id` | Gửi trường nào sửa trường đó: `title, slug, excerpt, bodyMd, coverUrl, coverAlt, coverCaption, type, lang, visibility, metaPublic, collectionId, tags`. Gửi kèm `updatedAt` lấy lúc mở editor: nếu bài đã bị lưu ở tab/máy khác thì trả `409`. |
| DELETE | `/api/posts/:id` | Xoá bài, các phiên bản, bình luận, like |
| POST | `/api/posts/:id/publish` | Chép bản nháp thành phiên bản mới và đăng → `{ version }` |
| POST | `/api/posts/:id/status` | `{ status: "draft" \| "published" \| "archived" }` (bỏ đăng, lưu trữ, khôi phục) |
| POST | `/api/posts/:id/duplicate` | → `201 { id, slug }` (bản sao riêng tư) |
| GET | `/api/posts/:id/revisions` | `{ revisions: [{ version, title, publishedAt, live }] }` |
| POST | `/api/posts/:id/revisions/:version/restore` | Chép phiên bản cũ vào bản nháp (chưa đăng) |

Giá trị hợp lệ: `type` = `article | tutorial | essay | note | diary`, `lang` = `vi | en`,
`visibility` = `public | unlisted | private`.

### Collections & tags

| Method | Đường dẫn | Body |
| --- | --- | --- |
| GET | `/api/collections` | `{ collections }` theo thứ tự cây, có `depth`, `posts` |
| POST | `/api/collections` | `{ name, slug?, description?, icon?, parentId?, visibility?, titlesPublic? }` |
| PATCH | `/api/collections/:id` | Các trường trên, hoặc `{ position }` để sắp xếp |
| DELETE | `/api/collections/:id` | Chỉ khi không còn bài và collection con (`409` nếu còn) |
| GET | `/api/tags` | `{ tags: [{ id, slug, posts }] }` |
| POST | `/api/tags` | `{ slug }` (tự chuyển “Tạm Thời” → `tam-thoi`) |
| PATCH | `/api/tags/:id` | `{ slug }` đổi tên |
| DELETE | `/api/tags/:id` | Xoá tag khỏi mọi bài |

### Bình luận

| Method | Đường dẫn | Body |
| --- | --- | --- |
| GET | `/api/comments?status=pending` | `{ comments, counts }` (`status` bỏ trống = tất cả) |
| PATCH | `/api/comments/:id` | `{ status: "pending" \| "approved" \| "hidden" \| "spam" }` |
| POST | `/api/comments/:id/reply` | `{ body }` trả lời với tư cách tác giả (tự duyệt luôn bình luận gốc) |
| DELETE | `/api/comments/:id` | Xoá cùng các trả lời |

### Cài đặt, thống kê, đăng nhập

| Method | Đường dẫn | Việc |
| --- | --- | --- |
| GET / PATCH | `/api/settings` | Nhóm `site`, `profile`, `currently`, `comments`. PATCH gửi nhóm nào thì thay cả nhóm đó. |
| GET | `/api/stats` | Số liệu cho Dashboard |
| GET | `/api/auth/google` | Bắt đầu đăng nhập Google (`?next=/posts`) |
| GET | `/api/auth/google/callback` | Google gọi lại (đăng ký URI này trong Google Cloud) |
| POST | `/api/auth/dev` | Đăng nhập dev (chỉ khi `AUTH_DEV_LOGIN=true` và không phải production) |
| POST | `/api/auth/logout` | Đăng xuất |
| DELETE | `/api/auth/sessions` | Đăng xuất mọi thiết bị khác |
| GET | `/api/health` | Kiểm tra DB |

### Gọi thử bằng curl

```bash
# lấy cookie bằng nút dev (chỉ ở local)
curl -si -X POST -H "Origin: http://localhost:3001" http://localhost:3001/api/auth/dev | grep -i set-cookie
# → ctcd_session=XXXX

C="ctcd_session=XXXX"
curl -H "Cookie: $C" http://localhost:3001/api/posts
curl -X POST -H "Cookie: $C" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
     -d '{"title":"Bài mới","tags":["rust"]}' http://localhost:3001/api/posts
curl -X POST -H "Cookie: $C" -H "Origin: http://localhost:3001" http://localhost:3001/api/posts/20/publish
```

## Thêm một API mới

1. Truy vấn/ghi trong `packages/core/src/queries/*` hoặc `mutations/*` (luôn dùng tham số `$1`, `$2`).
   Hàm ghi trả về `{ data, tags }`, trong đó `tags` là các cache tag public cần làm mới (xem `cache.ts`).
2. Route trong `apps/admin/app/api/.../route.ts`:
   ```ts
   export const POST = (req: Request) => adminRoute(req, "admin", async () => mutate(myMutation(await readJson(req))));
   ```
   `adminRoute` lo đăng nhập + chống CSRF, `mutate` lo làm mới cache.
