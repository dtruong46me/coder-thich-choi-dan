# Đăng nhập admin bằng Google

Code đã sẵn sàng (`packages/core/src/auth/google.ts`, `apps/admin/app/api/auth/google/*`). Bạn chỉ cần tạo
OAuth client trên Google Cloud và điền 2 giá trị vào `.env.local`.

Luồng: nút **Continue with Google** → `GET /api/auth/google` → trang chọn tài khoản của Google →
`GET /api/auth/google/callback` → kiểm tra email có trong `ADMIN_EMAILS` → tạo session (bảng `sessions`) →
cookie `ctcd_session` (httpOnly, 30 ngày).

## 1. Tạo OAuth client (khoảng 5 phút)

1. Vào https://console.cloud.google.com/ → chọn hoặc tạo một project (ví dụ `coderthichchoidan`).
2. **APIs & Services → OAuth consent screen** (giao diện mới gọi là *Google Auth Platform*):
   - User type: **External**.
   - App name: `Coder thích chơi đàn Admin`, support email: email của bạn.
   - Scopes: không cần thêm (app chỉ xin `openid email profile`).
   - **Test users**: thêm email Google bạn sẽ dùng để đăng nhập. Khi app ở chế độ *Testing* chỉ test user mới
     đăng nhập được, như vậy là đủ cho một trang admin cá nhân, không cần “Publish app”.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**:
     - `http://localhost:3001`
     - (khi deploy) `https://admin.coderthichchoidan.dev`
   - **Authorized redirect URIs**, phải khớp từng ký tự:
     - `http://localhost:3001/api/auth/google/callback`
     - (khi deploy) `https://admin.coderthichchoidan.dev/api/auth/google/callback`
   - Bấm **Create**, sao chép **Client ID** và **Client secret**.

Trang đăng nhập admin, khi chưa có key, cũng in ra đúng redirect URI cần điền (lấy từ `ADMIN_URL`).

## 2. Điền vào `.env.local`

```bash
GOOGLE_CLIENT_ID=1234567890-xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxxxxxx
ADMIN_EMAILS=email-google-cua-ban@gmail.com     # nhiều email thì cách nhau bằng dấu phẩy
ADMIN_URL=http://localhost:3001                 # phải khớp với redirect URI ở trên
```

Khởi động lại `npm run dev` (Next.js chỉ đọc `.env.local` khi khởi động).

## 3. Thử

1. Mở http://localhost:3001/login → nút **Continue with Google** đã bấm được.
2. Đăng nhập bằng email có trong `ADMIN_EMAILS` → vào Dashboard.
3. Thử với một email khác → quay về trang đăng nhập với thông báo “… is not an admin of this site”.
4. **Settings → Connections** hiện “Google sign-in: OK”.

Khi Google đã chạy, đặt `AUTH_DEV_LOGIN=false` để ẩn nút “Continue as …” (bản build production luôn tắt nút
này, kể cả khi quên).

## Lỗi hay gặp

| Thông báo | Nguyên nhân |
| --- | --- |
| `Error 400: redirect_uri_mismatch` (trang Google) | Redirect URI trong Google Cloud khác `ADMIN_URL` + `/api/auth/google/callback` (sai cổng, `http` vs `https`, thừa `/` cuối). |
| `Error 403: access_denied` | Email chưa có trong **Test users** của consent screen. |
| “Google did not accept the sign-in…” | Sai `GOOGLE_CLIENT_SECRET`, hoặc client bị xoá/đổi. |
| “Sign-in expired. Please try again.” | Quá 10 phút giữa lúc bấm nút và lúc quay về, hoặc trình duyệt chặn cookie. |
| “… is not an admin of this site” | Email không có trong `ADMIN_EMAILS` (không phân biệt hoa thường). |

## Bảo mật đã có

- PKCE + tham số `state` (chống giả mạo callback), cookie tạm `ctcd_oauth` 10 phút.
- Chỉ email đã xác minh (`email_verified`) và nằm trong `ADMIN_EMAILS`. Danh sách được kiểm tra lại ở mỗi
  request, nên xoá một email khỏi `ADMIN_EMAILS` (rồi khởi động lại) là khoá người đó ngay.
- Cookie phiên `httpOnly`, `SameSite=Lax`, `Secure` khi production. DB chỉ lưu SHA-256 của token.
- Mọi request ghi của admin kiểm tra `Origin` (chống CSRF).
- Settings → Account có nút **Sign out of other devices**.
