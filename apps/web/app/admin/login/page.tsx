import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { callbackUrl } from "@ctcd/core/auth/google";
import { afterLoginUrl, loginPost } from "@ctcd/core/auth/login-destination";
import { getOwnerEmail } from "@ctcd/core/auth/team";
import { env } from "@ctcd/core/env";
import { Brand } from "@ctcd/ui/Brand";
import { Icon } from "@ctcd/ui/Icon";
import { ThemeToggle } from "@ctcd/ui/Theme";
import { EmailLogin } from "@/admin/components/EmailLogin";
import { getAdmin } from "@/admin/lib/session";

export const metadata: Metadata = { title: "Sign in" };

const GoogleLogo = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6C12.4 13.4 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17z" />
    <path fill="#FBBC05" d="M10.5 28.8a14.5 14.5 0 0 1 0-9.6l-7.8-6a24 24 0 0 0 0 21.6l7.8-6z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z" />
  </svg>
);

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; signedOut?: string; post?: string }> }) {
  const { error, signedOut, post: requestedPost } = await searchParams;
  const post = loginPost(requestedPost);
  if (await getAdmin()) redirect(afterLoginUrl(post).href);
  const postQuery = post ? `?${new URLSearchParams({ post })}` : "";
  const google = env.googleConfigured;
  const owner = env.devLogin ? await getOwnerEmail() : null;

  return (
    <main className="login">
      <div className="stack" style={{ alignItems: "center", gap: 22, width: "100%" }}>
        <Brand name="Coder thich choi dan" href={env.webUrl} />
        <div className="card login__card">
          <div>
            <h1>Sign in</h1>
            <p className="muted" style={{ marginTop: 6, fontSize: 14 }}>
              {post ? "Use the account that has access to this post." : "Use the account your site owner added."}
            </p>
          </div>

          {error && (
            <div className="notice notice--bad" role="alert">
              <Icon name="alert" size={18} />
              <span>{error === "google-not-configured" ? "Google sign-in is not set up yet (see below)." : error}</span>
            </div>
          )}
          {signedOut && !error && (
            <div className="notice notice--info" role="status">
              <Icon name="check" size={18} />
              <span>You are signed out.</span>
            </div>
          )}

          {google ? (
            <a href={`/api/admin/auth/google${postQuery}`} className="btn google-btn">
              <GoogleLogo /> Continue with Google
            </a>
          ) : (
            <>
              <button type="button" className="btn google-btn" disabled>
                <GoogleLogo /> Continue with Google
              </button>
              <div className="notice" style={{ fontSize: 13 }}>
                <Icon name="info" size={16} />
                <div>
                  Google sign-in needs <code className="mono">GOOGLE_CLIENT_ID</code> and <code className="mono">GOOGLE_CLIENT_SECRET</code> in{" "}
                  <code className="mono">.env.local</code>. In Google Cloud, add this redirect URI:
                  <div className="mono" style={{ marginTop: 6, wordBreak: "break-all", color: "var(--ink)" }}>
                    {callbackUrl()}
                  </div>
                  Full steps: <code className="mono">docs/GOOGLE_AUTH.md</code>.
                </div>
              </div>
            </>
          )}

          {env.emailLogin && (
            <>
              <div className="divider">or</div>
              <EmailLogin post={post} />
            </>
          )}

          {env.devLogin && (
            <>
              <div className="divider">development only</div>
              <form method="post" action={`/api/admin/auth/dev${postQuery}`}>
                <button type="submit" className="btn btn--block">
                  <Icon name="user" /> Continue as {owner || "owner"}
                </button>
              </form>
              <p className="hint" style={{ marginTop: -8 }}>
                Shown because <code className="mono">AUTH_DEV_LOGIN=true</code>. Never available in production builds.
              </p>
            </>
          )}
        </div>
        <div className="row">
          <a href={post ? afterLoginUrl(post).href : env.webUrl} className="row muted" style={{ fontSize: 14 }}>
            <Icon name="chevronLeft" /> Back to the site
          </a>
          <ThemeToggle />
        </div>
      </div>
    </main>
  );
}
