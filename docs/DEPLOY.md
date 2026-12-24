# Deploy website và Admin

Một ứng dụng Next.js phục vụ cả trang chủ, /admin và /api/admin trên cùng tên miền.

## Vercel

1. Import repository từ nhánh master, chọn Next.js và Root Directory `apps/web`.
2. Bật **Include source files outside of the Root Directory in the Build Step** để dùng packages/core và packages/ui. Giữ lệnh cài đặt và build theo `apps/web/vercel.json`.
3. Cấu hình các biến Production bên dưới. Thay tên miền ví dụ bằng tên miền thực tế, không thêm /admin vào WEB_URL.
4. Trong Google Cloud, thêm redirect URI `https://coderthichchoidan.vercel.app/api/admin/auth/google/callback`. Xem [Google OAuth](GOOGLE_AUTH.md).
5. Deploy. Khi thay đổi biến môi trường, deploy lại.

```env
WEB_URL=https://coderthichchoidan.vercel.app
DATABASE_URL=<Neon pooled connection string>
DATABASE_SSL=true
OWNER_EMAIL=<email Google của chủ blog>
GOOGLE_CLIENT_ID=<client ID>
GOOGLE_CLIENT_SECRET=<client secret>
SMTP_USER=<địa chỉ Gmail gửi mã, tùy chọn>
SMTP_PASS=<app password, tùy chọn>
AUTH_DEV_LOGIN=false
```

Bỏ ADMIN_URL và để trống AUTH_COOKIE_DOMAIN. Admin làm mới cache trực tiếp. REVALIDATE_SECRET chỉ cần cho dịch vụ ngoài gọi POST /api/revalidate.

Hai biến SMTP bật đăng nhập bằng mã gửi qua email. Xem [Đăng nhập bằng email](EMAIL_LOGIN.md).

Dùng database đã có dữ liệu. Khi deploy bản Production, Vercel tự chạy các migration mới trước khi build (`buildCommand` trong `apps/web/vercel.json`); migration lỗi thì bản deploy dừng và web cũ vẫn chạy. Bản Preview không đổi database. Trên VPS, chạy `npm run db:migrate`. Không cần chạy seed khi deploy.

## VPS

Tạo .env.local ở thư mục gốc với cấu hình production. Chạy npm ci, npm run build và npm start. Dùng pm2 hoặc systemd để duy trì tiến trình và cấu hình Caddy hoặc Nginx chuyển tiếp toàn bộ tên miền qua HTTPS tới localhost:3000.

## Kiểm tra

- Mở / và /blog. Kiểm tra /api/health và /api/admin/health.
- Mở /admin trong cửa sổ riêng tư. Trình duyệt phải chuyển đến /admin/login.
- Đăng nhập Google và kiểm tra Dashboard, bài viết, bình luận và Settings.

## Ảnh bài viết

Trong Vercel Storage, tạo **Blob** với quyền **Public** và kết nối với project web ở môi trường Production.
Kiểm tra BLOB_READ_WRITE_TOKEN đã được thêm rồi redeploy. Muốn thử ở máy cá nhân, thêm token vào
.env.local ở thư mục gốc. Giữ token trên server. Khi chưa kết nối, vẫn có thể dùng URL HTTPS hoặc /images/...

Chọn Image trên thanh Markdown hoặc Add cover cho ảnh bìa. Paste link dùng URL HTTPS trực tiếp mà không cần Blob. Upload dùng kho Blob. Chọn JPEG, PNG hoặc WebP
tối đa 25 MB. Trình duyệt thu nhỏ ảnh lớn trước khi gửi (tối đa 4 MB). Server chuyển thành WebP tĩnh
với cạnh dài tối đa 1920 px, loại metadata và chỉ lưu đường dẫn vào bài viết.

**Ảnh có URL công khai ngay sau khi tải lên**, kể cả khi bài còn là nháp hoặc riêng tư.
Không tải ảnh nhạy cảm. Xóa bài hoặc thay ảnh không xóa file trên Blob vì bài khác có thể dùng chung URL.
Kiểm tra dung lượng và dọn ảnh không dùng trong Storage sau khi kiểm tra cả bản nháp và bản đã đăng.
