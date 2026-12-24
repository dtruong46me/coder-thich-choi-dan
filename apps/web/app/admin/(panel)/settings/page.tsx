import type { Metadata } from "next";
import { env } from "@ctcd/core/env";
import { hasPermission } from "@ctcd/core/auth/roles";
import { listTeamMembers, listTeamRoles } from "@ctcd/core/auth/team";
import { listAdminCollections } from "@ctcd/core/queries/admin";
import { getSettings } from "@ctcd/core/queries/public";
import { PageHeader } from "@/admin/components/PageHeader";
import { SettingsForm } from "@/admin/components/SettingsForm";
import { requireAdmin } from "@/admin/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const admin = await requireAdmin();
  const canManageSite = hasPermission(admin, "manage_settings");
  const [settings, collections, members, roles] = await Promise.all([
    canManageSite ? getSettings() : null,
    canManageSite ? listAdminCollections() : [],
    admin.role === "owner" ? listTeamMembers() : [],
    admin.role === "owner" ? listTeamRoles() : [],
  ]);
  return (
    <>
      <PageHeader title="Settings" description={canManageSite ? "Control what visitors see and manage admin access." : "Manage your sign-in and active sessions."} />
      <SettingsForm
        initial={settings}
        collections={collections.filter((c) => c.visibility === "public" || c.titlesPublic).map((c) => ({ slug: c.slug, name: c.name }))}
        members={members}
        roles={roles}
        account={{
          email: admin.email,
          role: admin.role,
          roleName: admin.roleName,
          permissions: admin.permissions,
          adminUrl: env.adminUrl,
          google: env.googleConfigured,
          emailLogin: env.emailLogin,
          devLogin: env.devLogin,
          webUrl: env.webUrl,
          revalidate: true,
        }}
      />
    </>
  );
}
