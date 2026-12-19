import type { HomeSettings, Settings } from "./types";

export const DEFAULT_HOME_SETTINGS: HomeSettings = {
  headline: "",
  intro: "",
  showHeadline: false,
  showIntro: false,
  showLatestPost: true,
  showCv: true,
  showTerminal: true,
};

export function withHomeSettings(settings: Omit<Settings, "home"> & { home?: Partial<HomeSettings> | null }): Settings {
  return {
    ...settings,
    home: {
      ...DEFAULT_HOME_SETTINGS,
      headline: settings.site.tagline,
      intro: settings.site.description,
      ...settings.home,
    },
  };
}
