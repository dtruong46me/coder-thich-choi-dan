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
| POST | `/api/revalidate` | `Authorization: Bearer <REVALIDATE_SECRET>`, `{ "tags": ["posts"] }`. Dùng cho yêu cầu bên ngoài. |
| GET | `/api/health` | `200 { ok: true }` khi kết nối được DB |
| GET | `/rss.xml` | RSS 30 bài mới nhất |

```bash
curl "http://localhost:3000/api/posts?tag=rust"
```

## Admin, `apps/web` (http://localhost:3000)

Cần cookie phiên `ctcd_session` (đăng nhập ở `/admin/login`). Sau mỗi thay đổi, admin tự làm mới cache của trang
public.

### Bài viết

| Method | Đường dẫn | Body / kết quả |
| --- | --- | --- |
| GET | `/api/admin/posts` | `{ posts: AdminPost[] }` (cả nháp, riêng tư; không kèm nội dung) |
| POST | `/api/admin/posts` | `{ title, slug?, excerpt?, bodyMd?, type?, lang?, visibility?, collectionId?, tags?, publish? }` → `201 { id, slug, updatedAt }`. Mặc định lưu nháp, `publish: true` đăng ngay nếu có quyền. |
| POST | `/api/admin/images` | Gửi trực tiếp JPEG, PNG hoặc WebP tối đa 4 MB. Trả về `{ url }` công khai. Cần quyền viết hoặc quản lý bài và BLOB_READ_WRITE_TOKEN. |
| GET | `/api/admin/posts/:id` | `{ post }` kèm `bodyMd` của bản nháp |
| PATCH | `/api/admin/posts/:id` | Gửi trường nào sửa trường đó: `title, slug, excerpt, bodyMd, coverUrl, coverAlt, coverCaption, type, lang, visibility, metaPublic, collectionId, tags`. Gửi kèm `updatedAt` lấy lúc mở editor: nếu bài đã bị lưu ở tab/máy khác thì trả `409`. Thêm `publish: true` để đăng trong cùng giao dịch. |
| DELETE | `/api/admin/posts/:id` | Xoá bài, các phiên bản, bình luận, like |
| POST | `/api/admin/posts/:id/publish` | Thay bản đã đăng bằng nội dung bản nháp hiện tại |
| POST | `/api/admin/posts/:id/status` | `{ status: "draft" \| "published" \| "archived" }` (bỏ đăng, lưu trữ, khôi phục) |
| POST | `/api/admin/posts/:id/duplicate` | → `201 { id, slug }` (bản sao riêng tư) |
| GET | `/api/admin/posts/:id/revisions` | `{ revisions: [{ version, title, publishedAt, live }] }` |
| POST | `/api/admin/posts/:id/revisions/:version/restore` | Chép phiên bản cũ vào bản nháp (chưa đăng) |

Giá trị hợp lệ: `type` = `article | tutorial | essay | note | diary`, `lang` = `vi | en`,
`visibility` = `public | unlisted | private`.

### Collections & tags

| Method | Đường dẫn | Body |
| --- | --- | --- |
| GET | `/api/admin/collections` | `{ collections }` theo thứ tự cây, có `depth`, `posts` |
| POST | `/api/admin/collections` | `{ name, slug?, description?, icon?, parentId?, visibility?, titlesPublic? }` |
| PATCH | `/api/admin/collections/:id` | Các trường trên, hoặc `{ position }` để sắp xếp |
| DELETE | `/api/admin/collections/:id` | Chỉ khi không còn bài và collection con (`409` nếu còn) |
| GET | `/api/admin/tags` | `{ tags: [{ id, slug, posts }] }` |
| POST | `/api/admin/tags` | `{ slug }` (tự chuyển “Tạm Thời” → `tam-thoi`) |
| PATCH | `/api/admin/tags/:id` | `{ slug }` đổi tên |
| DELETE | `/api/admin/tags/:id` | Xoá tag khỏi mọi bài |
| POST | `/api/admin/types` | `{ name }` thêm loại bài. `type` của bài là tên này, `""` (không có) hoặc `"diary"` |
| PATCH | `/api/admin/types/:id` | `{ name }` đổi tên, kể cả trên các bài đang dùng |
| DELETE | `/api/admin/types/:id` | Xoá loại; bài giữ nguyên, không còn loại |

### Bình luận

| Method | Đường dẫn | Body |
| --- | --- | --- |
| GET | `/api/admin/comments?status=pending` | `{ comments, counts }` (`status` bỏ trống = tất cả) |
| PATCH | `/api/admin/comments/:id` | `{ status: "pending" \| "approved" \| "hidden" \| "spam" }` |
| POST | `/api/admin/comments/:id/reply` | `{ body }` trả lời với tư cách tác giả (tự duyệt luôn bình luận gốc) |
| DELETE | `/api/admin/comments/:id` | Xoá cùng các trả lời |

### Cài đặt, thống kê, đăng nhập

| Method | Đường dẫn | Việc |
| --- | --- | --- |
| GET / PATCH | `/api/admin/settings` | Nhóm `site`, `profile`, `currently`, `comments`. PATCH gửi nhóm nào thì thay cả nhóm đó. |
| GET | `/api/admin/stats` | Số liệu cho Dashboard |
| GET | `/api/admin/auth/google` | Bắt đầu đăng nhập Google (`?next=/posts`) |
| POST | `/api/admin/auth/email` | Gửi mã đăng nhập tới `{ email }` nếu email có quyền (luôn trả `ok`) |
| POST | `/api/admin/auth/email/verify` | Đăng nhập bằng `{ email, code, post? }`, trả `{ url }` |
| GET | `/api/admin/auth/google/callback` | Google gọi lại (đăng ký URI này trong Google Cloud) |
| POST | `/api/admin/auth/dev` | Đăng nhập dev (chỉ khi `AUTH_DEV_LOGIN=true` và không phải production) |
| POST | `/api/admin/auth/logout` | Đăng xuất |
| DELETE | `/api/admin/auth/sessions` | Đăng xuất mọi thiết bị khác |
| GET | `/api/admin/health` | Kiểm tra DB |

### Gọi thử bằng curl

```bash
# lấy cookie bằng nút dev (chỉ ở local)
curl -si -X POST -H "Origin: http://localhost:3000" http://localhost:3000/api/admin/auth/dev | grep -i set-cookie
# → ctcd_session=XXXX

C="ctcd_session=XXXX"
curl -H "Cookie: $C" http://localhost:3000/api/admin/posts
curl -X POST -H "Cookie: $C" -H "Origin: http://localhost:3000" -H "Content-Type: application/json" \
     -d '{"title":"Bài mới","tags":["rust"]}' http://localhost:3000/api/admin/posts
curl -X POST -H "Cookie: $C" -H "Origin: http://localhost:3000" http://localhost:3000/api/admin/posts/20/publish
```

## Thêm một API mới

1. Truy vấn/ghi trong `packages/core/src/queries/*` hoặc `mutations/*` (luôn dùng tham số `$1`, `$2`).
   Hàm ghi trả về `{ data, tags }`, trong đó `tags` là các cache tag public cần làm mới (xem `cache.ts`).
2. Route trong `apps/web/app/api/admin/.../route.ts`:
   ```ts
   export const POST = (req: Request) => adminRoute(req, "admin", async () => mutate(myMutation(await readJson(req))));
   ```
   `adminRoute` lo đăng nhập + chống CSRF, `mutate` lo làm mới cache.
