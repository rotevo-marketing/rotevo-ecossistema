import { ContentTablerIcon } from "@/Components/ContentTablerIcon";
import { editorialChannelTone, getEditorialChannel } from "@/lib/editorial/channels";

export function EditorialChannelIcon({ value, size = 15 }: { value: string; size?: number }) {
  const channel = getEditorialChannel(value);
  return (
    <span className="inline-flex shrink-0 items-center rounded-sm p-px" style={{ color: channel.color, backgroundColor: channel.background }}>
      <ContentTablerIcon name={channel.icon} size={size} />
    </span>
  );
}

export function EditorialChannelBadge({ value, className }: { value: string; className: string }) {
  const channel = getEditorialChannel(value);
  return <span className={("whitespace-nowrap "+(className??"")).trim()} style={editorialChannelTone(channel)}>{channel.label}</span>;
}
