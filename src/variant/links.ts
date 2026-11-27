import { resolveWebsiteBaseUrl } from "./websiteLink";

export const roomRulesUrl = "https://ygo233.com/usage";

function communityUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^https:\/\/[^/]/i.test(value.trim())) return;
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

const publicConfig = window.__SRVPRO_DUEL_CONFIG__;
export const communityLinks = {
  source: "https://github.com/301zrg/srvprotiantiweb",
  upstream: "https://github.com/DarkNeos/neos-ts",
  website: resolveWebsiteBaseUrl(publicConfig?.websiteBaseUrl),
  discord: communityUrl(publicConfig?.discordUrl),
  qq: communityUrl(publicConfig?.qqUrl),
};
