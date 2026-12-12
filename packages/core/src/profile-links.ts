export const PROFILE_LINK_SERVICES = [
  { id: "github", label: "GitHub", icon: "github" },
  { id: "linkedin", label: "LinkedIn", icon: "linkedin" },
  { id: "website", label: "Website", icon: "globe" },
  { id: "youtube", label: "YouTube", icon: "youtube" },
  { id: "tiktok", label: "TikTok", icon: "tiktok" },
  { id: "instagram", label: "Instagram", icon: "instagram" },
  { id: "rss", label: "RSS", icon: "rss" },
] as const;

export type ProfileLinkService = (typeof PROFILE_LINK_SERVICES)[number]["id"] | "custom";
export type ProfileLink = { service: ProfileLinkService; url: string; visible: boolean; label?: string };

export function isProfileLinkUrl(url: string, service: ProfileLinkService): boolean {
  if (service === "rss" && url === "/rss.xml") return true;
  if (!/^https:\/\/[^\s\\]+$/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return !!parsed.hostname && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function legacyProfileLinks(github: unknown): ProfileLink[] {
  const links: ProfileLink[] = [{ service: "rss", url: "/rss.xml", visible: true }];
  if (typeof github === "string" && isProfileLinkUrl(github.trim(), "github")) {
    links.unshift({ service: "github", url: github.trim(), visible: true });
  }
  return links;
}

export function visibleProfileLinks(links: ProfileLink[]) {
  return links.flatMap((link) => {
    if (!link.visible || !isProfileLinkUrl(link.url, link.service)) return [];
    const service = PROFILE_LINK_SERVICES.find(({ id }) => id === link.service);
    return [{ ...link, label: service?.label ?? link.label ?? "Website", icon: service?.icon ?? "globe" }];
  });
}
