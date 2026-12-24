// POST /api/admin/auth/email { email } — sends a sign-in code when that email has access.
import { after } from "next/server";
import { cookies } from "next/headers";
import { CODE_MINUTES, EMAIL_CODE_COOKIE, EMAIL_CODE_PATH, isBrowserToken, newBrowserToken, sendLoginCode } from "@ctcd/core/auth/email-code";
import { env } from "@ctcd/core/env";
import { assertSameOrigin, handle, readJson } from "@ctcd/core/http";
import { email, HttpError } from "@ctcd/core/validate";
import { getSettings } from "@/lib/data";

export const maxDuration = 60;

export function POST(request: Request) {
  return handle(async () => {
    assertSameOrigin(request, [env.webUrl]);
    if (!env.emailLogin) throw new HttpError(404, "Email sign-in is not set up.");
    const address = email((await readJson(request)).email);

    // The same token is kept when asking again, so an earlier code still works if no new one is sent.
    const jar = await cookies();
    const saved = jar.get(EMAIL_CODE_COOKIE)?.value;
    const browser = isBrowserToken(saved) ? saved : newBrowserToken();
    jar.set({ name: EMAIL_CODE_COOKIE, value: browser, httpOnly: true, sameSite: "strict", secure: env.isProd, path: EMAIL_CODE_PATH, maxAge: CODE_MINUTES * 60 + 60 });

    // After the answer, so its timing does not tell whether the email has access.
    after(async () => {
      try {
        await sendLoginCode(address, browser, (await getSettings()).site.name);
      } catch (error) {
        console.error("Could not send a sign-in code:", error);
      }
    });
    return { ok: true };
  });
}
