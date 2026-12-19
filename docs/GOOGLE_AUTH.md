# Đăng nhập admin bằng Google

Code đã sẵn sàng (`packages/core/src/auth/google.ts`, `apps/web/app/api/admin/auth/google/*`). Bạn chỉ cần tạo
OAuth client trên Google Cloud và điền 2 giá trị vào `.env.local`.

Luồng: nút **Continue with Google** → `GET /api/admin/auth/google` → trang chọn tài khoản của Google →
`GET /api/admin/auth/google/callback` → kiểm tra email của Owner hoặc thành viên được cấp quyền → tạo session (bảng `sessions`) →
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
     - `http://localhost:3000`
     - (khi deploy) `https://coderthichchoidan.dev`
   - **Authorized redirect URIs**, phải khớp từng ký tự:
     - `http://localhost:3000/api/admin/auth/google/callback`
     - (khi deploy) `https://coderthichchoidan.dev/api/admin/auth/google/callback`
   - Bấm **Create**, sao chép **Client ID** và **Client secret**.

Trang đăng nhập admin, khi chưa có key, cũng in ra đúng redirect URI cần điền (lấy từ `WEB_URL`).

## 2. Điền vào `.env.local`

```bash
GOOGLE_CLIENT_ID=1234567890-xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxxxxxx
OWNER_EMAIL=email-google-cua-ban@gmail.com
WEB_URL=http://localhost:3000                 # phải khớp với redirect URI ở trên
```

Khởi động lại `npm run dev` (Next.js chỉ đọc `.env.local` khi khởi động).

## 3. Thử

1. Mở http://localhost:3000/admin/login → nút **Continue with Google** đã bấm được.
2. Đăng nhập bằng email Owner, rồi mở **Settings → Team access** để thêm thành viên.
3. Thành viên đăng nhập qua cùng trang `/admin/login`, bằng đúng email Google đã được thêm. Nếu ứng dụng Google
   OAuth đang ở chế độ Testing, thêm họ vào danh sách Test users trong Google Cloud.
4. Thử với một email chưa được cấp quyền. Trang đăng nhập sẽ hiện “This Google account does not have access”.
5. **Settings → Connections** hiện “Google sign-in: OK”.

Khi Google đã chạy, đặt `AUTH_DEV_LOGIN=false` để ẩn nút “Continue as …” (bản build production luôn tắt nút
này, kể cả khi quên).

## Lỗi hay gặp

| Thông báo | Nguyên nhân |
| --- | --- |
| `Error 400: redirect_uri_mismatch` (trang Google) | Redirect URI trong Google Cloud khác `WEB_URL` + `/api/admin/auth/google/callback` (sai cổng, `http` vs `https`, thừa `/` cuối). |
| `Error 403: access_denied` | Email chưa có trong **Test users** của consent screen. |
| “Google did not accept the sign-in…” | Sai `GOOGLE_CLIENT_SECRET`, hoặc client bị xoá/đổi. |
| “Sign-in expired. Please try again.” | Quá 10 phút giữa lúc bấm nút và lúc quay về, hoặc trình duyệt chặn cookie. |
| “This Google account does not have access” | Đăng nhập bằng email đã được Owner thêm trong **Team access**. |

## Bảo mật đã có

- PKCE + tham số `state` (chống giả mạo callback), cookie tạm `ctcd_oauth` 10 phút.
- Quyền được kiểm tra lại ở mỗi request. Owner có thể đổi vai trò hoặc thu hồi quyền trong **Team access**.
- Trong **Team access → Roles and permissions**, Owner có thể tạo vai trò có tên riêng và bật/tắt từng quyền.
  Ví dụ, vai trò **Premium reader** chỉ cần quyền **Read Diary** để đọc nhật ký đã xuất bản. Quyền **Edit blog posts**
  có thể dùng riêng với **Edit Diary** và **Access private blog posts**.
- Trong **Team access → Transfer ownership**, Owner có thể chọn một thành viên làm Owner mới.
  Owner cũ sẽ nhận vai trò trước đó của thành viên này. Quyền sở hữu được lưu trong cơ sở dữ liệu.
- Với cấu hình cũ, email đầu tiên trong `ADMIN_EMAILS` là Owner khi chưa đặt `OWNER_EMAIL`. Migration
  `004_team_access.sql` đưa các email còn lại vào vai trò Admin. Migration `006_transferable_owner.sql`
  lưu Owner ban đầu vào cơ sở dữ liệu, sau đó dùng **Transfer ownership** để chuyển quyền.
- Cookie phiên `httpOnly`, `SameSite=Lax`, `Secure` khi production. DB chỉ lưu SHA-256 của token.
- Mọi request ghi của admin kiểm tra `Origin` (chống CSRF).
- Settings → Account có nút **Sign out of other devices**.
