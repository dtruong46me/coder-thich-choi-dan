# Deploy

Hai app deploy riêng, dùng chung một PostgreSQL:

```text
coderthichchoidan.dev        → apps/web     (public)
admin.coderthichchoidan.dev  → apps/admin   (admin)
             └──────── cùng DATABASE_URL ────────┘
```

## Biến môi trường production (cho **cả hai** app)

```bash
DATABASE_URL=postgresql://user:pass@host:5432/notebook?sslmode=require
DATABASE_SSL=true
WEB_URL=https://coderthichchoidan.dev
ADMIN_URL=https://admin.coderthichchoidan.dev
REVALIDATE_SECRET=<chuỗi ngẫu nhiên dài, giống nhau ở 2 app>
ADMIN_EMAILS=email-google-cua-ban@gmail.com
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
AUTH_DEV_LOGIN=false
AUTH_COOKIE_DOMAIN=.coderthichchoidan.dev   # để trang public nhận ra bạn đã đăng nhập admin
```

Trong Google Cloud thêm redirect URI `https://admin.coderthichchoidan.dev/api/auth/google/callback`
(xem [GOOGLE_AUTH.md](GOOGLE_AUTH.md)).

## Cách 1: Vercel (dễ nhất)

1. Tạo database Postgres (Vercel Postgres/Neon/Supabase), lấy connection string.
2. Từ máy: `npm run db:push -- --to "<connection string>"` (tạo bảng + đưa dữ liệu lên).
3. Vercel → **Add New Project** → chọn repo này **hai lần**:
   - Project `ctcd-web`: Root Directory `apps/web`.
   - Project `ctcd-admin`: Root Directory `apps/admin`.
   Vercel tự nhận npm workspaces. Thêm các biến môi trường ở trên cho mỗi project.
4. Gắn domain: `coderthichchoidan.dev` → ctcd-web, `admin.coderthichchoidan.dev` → ctcd-admin.

Lần sau có migration mới: chạy `DATABASE_URL=<prod> DATABASE_SSL=true npm run db:migrate` trước khi deploy.

## Cách 2: VPS (một máy chủ Linux)

```bash
git clone <repo> && cd coder-thich-choi-dan
cp .env.example .env.local && nano .env.local    # điền biến production
./scripts/deploy.sh                              # cài, migrate, build
# chạy lâu dài (ví dụ bằng pm2):
npx pm2 start "npm run start:web" --name ctcd-web
npx pm2 start "npm run start:admin" --name ctcd-admin
```

Rồi đặt Nginx/Caddy trỏ `coderthichchoidan.dev` → `localhost:3000`, `admin.…` → `localhost:3001`, có HTTPS.
Ví dụ Caddy:

```text
coderthichchoidan.dev {
  reverse_proxy localhost:3000
}
admin.coderthichchoidan.dev {
  reverse_proxy localhost:3001
}
```

## Kiểm tra sau khi deploy

- `https://coderthichchoidan.dev/api/health` và `https://admin.…/api/health` trả `{ "ok": true }`.
- Đăng nhập admin bằng Google, sửa một bài, bấm Publish: trang public đổi ngay (nếu chưa đổi, kiểm tra
  `REVALIDATE_SECRET` giống nhau và admin gọi được `WEB_URL`).
- Admin → Settings → Connections: cả ba mục OK.
