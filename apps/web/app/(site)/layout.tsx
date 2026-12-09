import { OwnerBar } from "@/components/OwnerBar";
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
      <SiteHeader siteName={settings.site.name} />
      <div id="main">{children}</div>
      <SiteFooter settings={settings} />
    </>
  );
}
