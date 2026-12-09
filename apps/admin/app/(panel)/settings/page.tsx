import type { Metadata } from "next";
import { env } from "@ctcd/core/env";
import { listCollectionTree } from "@ctcd/core/queries/admin";
import { getSettings } from "@ctcd/core/queries/public";
import { PageHeader } from "@/components/PageHeader";
import { SettingsForm } from "@/components/SettingsForm";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [admin, settings, collections] = await Promise.all([requireAdmin(), getSettings(), listCollectionTree()]);
  return (
    <>
      <PageHeader title="Settings" description="Site details, the About page, comments and your account." />
      <SettingsForm
        initial={settings}
        collections={collections.filter((c) => !c.parentId).map((c) => ({ slug: c.slug, name: c.name }))}
        account={{
          email: admin.email,
          adminEmails: env.adminEmails,
          google: env.googleConfigured,
          devLogin: env.devLogin,
          webUrl: env.webUrl,
          revalidate: !!env.revalidateSecret,
        }}
      />
    </>
  );
}
