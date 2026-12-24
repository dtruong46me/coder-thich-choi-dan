// Sign-in with a 6-digit code sent by email.
//
//   1. POST /api/admin/auth/email { email }              → code sent if that email has access
//   2. POST /api/admin/auth/email/verify { email, code } → session
//
// A code works once, for ten minutes, for five tries, and only in the browser that asked for
// it. The answer to step 1 never tells whether an email has access.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { one, query, transaction } from "../db";
import { env } from "../env";
import { sendMail } from "../mail";
import { HttpError } from "../validate";
import { getTeamRole } from "./team";

export const EMAIL_CODE_COOKIE = "ctcd_email_code";
export const EMAIL_CODE_PATH = "/api/admin/auth/email";
export const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const WAIT_SECONDS = 55; // the page offers "Send again" after 60
const PER_HOUR = 5;
const PER_DAY = 15;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const codeHash = (code: string, browser: string) => createHmac("sha256", browser).update(code).digest("hex");

export const newBrowserToken = () => randomBytes(32).toString("base64url");
export const isBrowserToken = (value: string | undefined): value is string => !!value && /^[\w-]{43}$/.test(value);

/** Sends a code when the email has access and is within its limits; otherwise does nothing. */
export async function sendLoginCode(address: string, browser: string, siteName: string) {
  const email = address.trim().toLowerCase();
  if (!(await getTeamRole(email))) return;
  const code = String(randomInt(1_000_000)).padStart(6, "0");

  const id = await transaction(async (db) => {
    await query("SELECT pg_advisory_xact_lock(hashtext('login_code:' || $1))", [email], db);
    await query("DELETE FROM login_codes WHERE created_at < now() - interval '1 day'", [], db);
    const sent = (await one<{ recent: number; hour: number; day: number }>(
      `SELECT count(*) FILTER (WHERE created_at > now() - make_interval(secs => $2)) AS recent,
              count(*) FILTER (WHERE created_at > now() - interval '1 hour') AS hour,
              count(*) AS day
       FROM login_codes WHERE email = $1`,
      [email, WAIT_SECONDS], db,
    ))!;
    if (sent.recent || sent.hour >= PER_HOUR || sent.day >= PER_DAY) return null;
    return (await one<{ id: number }>(
      `INSERT INTO login_codes (email, browser_hash, code_hash, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(mins => $4)) RETURNING id`,
      [email, sha256(browser), codeHash(code, browser), CODE_MINUTES], db,
    ))!.id;
  });
  if (id === null) return;

  try {
    await sendMail({ to: email, ...message(code, siteName) });
  } catch (error) {
    await query("DELETE FROM login_codes WHERE id = $1", [id]); // a failed send does not count
    throw error;
  }
}

/** Checks a code and returns who signed in. Every call uses up one try. */
export async function checkLoginCode(address: string, code: string, browser: string | undefined) {
  const email = address.trim().toLowerCase();
  const wrong = new HttpError(400, "That code is wrong or has expired. Check the newest email, or send a new code.");
  if (!isBrowserToken(browser) || !/^\d{6}$/.test(code)) throw wrong;
  const row = await one<{ id: number; code_hash: string }>(
    `UPDATE login_codes SET attempts = attempts + 1
     WHERE id = (SELECT id FROM login_codes WHERE email = $1 AND browser_hash = $2 ORDER BY id DESC LIMIT 1)
       AND used_at IS NULL AND expires_at > now() AND attempts < $3
     RETURNING id, code_hash`,
    [email, sha256(browser), MAX_ATTEMPTS],
  );
  if (!row || !timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(codeHash(code, browser)))) throw wrong;
  if (!(await one("UPDATE login_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id", [row.id]))) throw wrong;
  if (!(await getTeamRole(email))) throw new HttpError(403, "This email no longer has access.");

  // Keep the name and photo from an earlier Google sign-in.
  const known = await one<{ name: string; picture: string }>(
    "SELECT name, picture FROM sessions WHERE email = $1 AND name <> '' ORDER BY (picture <> '') DESC, created_at DESC LIMIT 1", [email]);
  return { email, name: known?.name || email.split("@")[0]!, picture: known?.picture ?? "" };
}

const escapeHtml = (value: string) => value.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function message(code: string, siteName: string) {
  const host = new URL(env.webUrl).host;
  const name = escapeHtml(siteName);
  const intro = `Enter this code on ${host} to sign in:`;
  const expiry = `The code expires in ${CODE_MINUTES} minutes and works once.`;
  const ignore = "If you did not ask for it, you can ignore this email.";
  // Tables and inline styles: mail apps drop most other CSS.
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  return {
    subject: `${code} is your ${siteName.replace(/\s+/g, " ")} sign-in code`,
    text: `${intro}\n\n${code}\n\n${expiry}\n${ignore}\n\n${siteName}\n${env.webUrl}\n`,
    html: `<!doctype html>
<html lang="en"><body style="margin:0;padding:0;background:#f5f0e8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0e8"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px;background:#fffdf8;border:1px solid #e4dacb;border-radius:12px;${font};color:#1f1a15">
<tr><td style="padding:24px 28px 18px;border-bottom:1px solid #eee6d9">
<img src="${env.webUrl}/apple-icon.png" width="28" height="28" alt="" style="vertical-align:middle;border-radius:6px"><span style="vertical-align:middle;padding-left:10px;font-size:16px;font-weight:600">${name}</span>
</td></tr>
<tr><td style="padding:26px 28px 28px;font-size:15px;line-height:1.6">
<p style="margin:0">${escapeHtml(intro)}</p>
<p style="margin:20px 0;padding:18px 0;background:#f5f0e8;border-radius:8px;text-align:center;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:6px;text-indent:6px">${code}</p>
<p style="margin:0">${expiry}</p>
<p style="margin:14px 0 0;font-size:13px;color:#7a6e60">${ignore}</p>
</td></tr></table>
<p style="margin:18px 0 0;${font};font-size:12px"><a href="${env.webUrl}" style="color:#7a6e60">${host}</a></p>
</td></tr></table>
</body></html>`,
  };
}
