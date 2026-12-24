/** Server-side configuration, read from the repo-root .env.local (see .env.example). */
const list = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const env = {
  get databaseUrl() {
    return process.env.DATABASE_URL ?? "";
  },
  get databaseSsl() {
    return process.env.DATABASE_SSL === "true";
  },
  get webUrl() {
    return (process.env.WEB_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get adminUrl() {
    return this.webUrl + "/admin";
  },
  get revalidateSecret() {
    return process.env.REVALIDATE_SECRET ?? "";
  },
  get ownerEmail() {
    return process.env.OWNER_EMAIL?.trim().toLowerCase() || list(process.env.ADMIN_EMAILS)[0] || "";
  },
  get googleClientId() {
    return process.env.GOOGLE_CLIENT_ID ?? "";
  },
  get googleClientSecret() {
    return process.env.GOOGLE_CLIENT_SECRET ?? "";
  },
  get googleConfigured() {
    return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  },
  /** Outgoing email. SMTP_USER and SMTP_PASS are enough for Gmail. */
  get smtp() {
    const user = process.env.SMTP_USER?.trim() ?? "";
    const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
    const pass = process.env.SMTP_PASS ?? "";
    return {
      host,
      port: Number(process.env.SMTP_PORT) || 465,
      user,
      pass: host === "smtp.gmail.com" ? pass.replace(/\s/g, "") : pass, // Google shows app passwords in groups of four
      from: process.env.MAIL_FROM?.trim() || user,
    };
  },
  get emailLogin() {
    return !!(process.env.SMTP_USER && process.env.SMTP_PASS);
  },
  /** Dev-only "continue as admin" button. Never on in production. */
  get devLogin() {
    return process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_LOGIN === "true";
  },
  get cookieDomain() {
    return process.env.AUTH_COOKIE_DOMAIN || undefined;
  },
  get isProd() {
    return process.env.NODE_ENV === "production";
  },
};
