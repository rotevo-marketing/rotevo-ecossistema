import type { ContentIconName } from "@/Components/ContentTablerIcon";

type EditorialChannel = {
  value: string;
  label: string;
  icon: ContentIconName;
  color: string;
  background: string;
  textColor?: string;
};

export const editorialChannels: readonly EditorialChannel[] = [
  { value: "Instagram", label: "Instagram", icon: "brand-instagram", color: "#BE185D", background: "#FCE7F1" },
  { value: "Facebook", label: "Facebook", icon: "brand-facebook", color: "#1877F2", background: "#E4EEFF", textColor: "#1465CE" },
  { value: "LinkedIn", label: "LinkedIn", icon: "brand-linkedin", color: "#0A66C2", background: "#DCECF5" },
  { value: "YouTube", label: "YouTube", icon: "brand-youtube", color: "#CC0000", background: "#FEE4E4" },
  { value: "TikTok", label: "TikTok", icon: "brand-tiktok", color: "#18181B", background: "#E5E7EB" },
  { value: "Pinterest", label: "Pinterest", icon: "brand-pinterest", color: "#BD081C", background: "#FCE2E6" },
  { value: "Threads", label: "Threads", icon: "brand-threads", color: "#202020", background: "#E9E9E9" },
  { value: "X", label: "X (Twitter)", icon: "brand-x", color: "#14171A", background: "#DDE0E5" },
  { value: "WhatsApp", label: "WhatsApp", icon: "brand-whatsapp", color: "#16834D", background: "#DDF6E6", textColor: "#147947" },
  { value: "Telegram", label: "Telegram", icon: "brand-telegram", color: "#087FAE", background: "#DDF4FC", textColor: "#07729D" },
  { value: "Bluesky", label: "Bluesky", icon: "brand-bluesky", color: "#0284C7", background: "#E0F2FE", textColor: "#0270A9" },
  { value: "Snapchat", label: "Snapchat", icon: "brand-snapchat", color: "#857000", background: "#FFF8CC" },
  { value: "Twitch", label: "Twitch", icon: "brand-twitch", color: "#7738CB", background: "#EEE3FF" },
  { value: "Reddit", label: "Reddit", icon: "brand-reddit", color: "#D83B00", background: "#FFE5D9", textColor: "#BD3400" },
  { value: "Spotify", label: "Spotify", icon: "brand-spotify", color: "#247B28", background: "#E3F6D8" },
  { value: "Site/Blog", label: "Site ou blog", icon: "link", color: "#0F766E", background: "#E0F2F1" },
  { value: "E-mail", label: "E-mail", icon: "mail", color: "#97621D", background: "#F7EAD8", textColor: "#8F5D1C" },
  { value: "Tráfego pago", label: "Tráfego pago", icon: "rocket", color: "#6941C6", background: "#E6E0FD" },
];

export const primaryEditorialChannelValues = ["Facebook", "Instagram", "LinkedIn", "TikTok", "YouTube", "Tráfego pago"] as const;

function normalizeChannel(value: string) {
  return value.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu, "");
}

const channelsByName = new Map(editorialChannels.flatMap(channel => [
  [normalizeChannel(channel.value), channel] as const,
  [normalizeChannel(channel.label), channel] as const,
]));

export function getEditorialChannel(value?: string): EditorialChannel {
  const label = value?.trim() || "Canal não informado";
  return channelsByName.get(normalizeChannel(label)) ?? {
    value: label, label, icon: "link", color: "#475569", background: "#E5E7EB",
  };
}

export function getEditorialChannelFilters(usedValues: string[]) {
  const primary = primaryEditorialChannelValues.map(getEditorialChannel);
  const byValue = new Map(primary.map(channel => [channel.value, channel]));
  const additional: EditorialChannel[] = [];
  for (const value of usedValues) {
    if (!value?.trim()) continue;
    const channel = getEditorialChannel(value);
    if (byValue.has(channel.value)) continue;
    byValue.set(channel.value, channel);
    additional.push(channel);
  }
  additional.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  return { primary, additional, byValue };
}

export function editorialChannelTone(channel: EditorialChannel) {
  return { color: channel.textColor ?? channel.color, backgroundColor: channel.background };
}
