# Đăng nhập bằng mã gửi qua email

Trang `/admin/login`: nhập email → nhận mã 6 số → nhập mã → vào. Chỉ Owner và các email trong
**Settings → Team access** nhận được mã. Đăng nhập Google vẫn dùng như cũ.

## 1. Lấy app password của Gmail

1. Bật xác minh 2 bước cho tài khoản Gmail dùng để gửi: https://myaccount.google.com/security
2. Mở https://myaccount.google.com/apppasswords, đặt tên (ví dụ `blog`), bấm **Create**.
3. Sao chép mật khẩu 16 chữ cái. Đây không phải mật khẩu Gmail, và xoá được bất cứ lúc nào.

## 2. Tạo bảng `login_codes`

```bash
npm run db:migrate
```

Trên Vercel không cần chạy: bản deploy Production tự tạo bảng. Lệnh này dành cho máy cá nhân và VPS.

## 3. Điền biến môi trường

Vào `.env.local`, hoặc Vercel → Settings → Environment Variables (Production) rồi deploy lại:

```env
SMTP_USER=dia-chi-gui@gmail.com
SMTP_PASS=abcd efgh ijkl mnop
```

Ô nhập email hiện ra khi có đủ hai biến. Dịch vụ khác Gmail thì thêm `SMTP_HOST`, `SMTP_PORT` (465 hoặc 587)
và `MAIL_FROM`.

## Giới hạn

- Mã dùng một lần, hết hạn sau 10 phút, nhập sai tối đa 5 lần, chỉ dùng được trên trình duyệt đã yêu cầu.
- Mỗi email: một mã mỗi phút, 5 mã mỗi giờ, 15 mã mỗi ngày.
- Trang không cho biết email có quyền hay không, để người lạ không dò được.

## Không nhận được mã

- Xem thư mục spam, và kiểm tra email đã có trong Team access.
- Xem log của server (Vercel → Logs), tìm `Could not send a sign-in code`:
  - `Invalid login` / `535`: sai app password.
  - `relation "login_codes" does not exist`: chưa chạy bước 2; trên Vercel thì deploy lại bản Production.
