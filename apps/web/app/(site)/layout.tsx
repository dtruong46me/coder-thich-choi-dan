import { loginUrl } from "@ctcd/core/auth/login-destination";
import { OwnerBar } from "@/components/OwnerBar";
import { SiteBreadcrumb } from "@/components/SiteBreadcrumb";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getSettings } from "@/lib/data";
import { getAdmin } from "@/lib/viewer";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [settings, admin] = await Promise.all([getSettings(), getAdmin()]);
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {admin && <OwnerBar admin={admin} />}
      <SiteHeader siteName={settings.site.name} signInHref={admin ? undefined : loginUrl().href} />
      <SiteBreadcrumb />
      <div id="main">{children}</div>
      <SiteFooter settings={settings} />
    </>
  );
}
