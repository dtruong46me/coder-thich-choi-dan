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
  const note = `It works once and expires in ${CODE_MINUTES} minutes. Enter it only on ${new URL(env.webUrl).host}.`;
  const ignore = "If you did not try to sign in, ignore this email. Nobody can sign in without the code.";
  return {
    subject: `${code} is your ${siteName.replace(/\s+/g, " ")} sign-in code`,
    text: `Your sign-in code: ${code}\n\n${note}\n\n${ignore}\n`,
    html: `<div style="max-width:440px;margin:0 auto;padding:24px;font:16px/1.6 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#1f1b16">
<p style="margin:0 0 6px">Your ${escapeHtml(siteName)} sign-in code:</p>
<p style="margin:0 0 18px;padding:14px 0;border:1px solid #ddd3c4;border-radius:8px;text-align:center;font:700 32px/1.2 Consolas,Menlo,monospace;letter-spacing:8px">${code}</p>
<p style="margin:0 0 10px">${escapeHtml(note)}</p>
<p style="margin:0;color:#75695b;font-size:14px">${ignore}</p>
</div>`,
  };
}
