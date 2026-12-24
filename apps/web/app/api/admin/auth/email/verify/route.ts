// POST /api/admin/auth/email/verify { email, code, post? } — signs in with the code from the email.
import { cookies } from "next/headers";
import { checkLoginCode, EMAIL_CODE_COOKIE, EMAIL_CODE_PATH } from "@ctcd/core/auth/email-code";
import { afterLoginUrl, loginPost } from "@ctcd/core/auth/login-destination";
import { createSession, sessionCookie } from "@ctcd/core/auth/session";
import { env } from "@ctcd/core/env";
import { assertSameOrigin, handle, readJson } from "@ctcd/core/http";
import { email, HttpError, str } from "@ctcd/core/validate";

export function POST(request: Request) {
  return handle(async () => {
    assertSameOrigin(request, [env.webUrl]);
    if (!env.emailLogin) throw new HttpError(404, "Email sign-in is not set up.");
    const body = await readJson(request);
    const jar = await cookies();
    const user = await checkLoginCode(email(body.email), str(body.code, "Code", { max: 20, required: true }), jar.get(EMAIL_CODE_COOKIE)?.value);
    const { token, expires } = await createSession(user);
    jar.set({ ...sessionCookie(expires), value: token });
    jar.delete({ name: EMAIL_CODE_COOKIE, path: EMAIL_CODE_PATH });
    return { url: afterLoginUrl(loginPost(body.post)).href };
  });
}
