import { UserRound } from "lucide-react";

export function Avatar({ name }: { name?: string | null }) {
  const parts =
    name
      ?.split("@")[0]
      .trim()
      .split(/[\s._+-]+/)
      .filter(Boolean) ?? [];
  const initials = [parts[0], parts.length > 1 ? parts.at(-1) : null]
    .map((part) => (part ? Array.from(part)[0] : ""))
    .join("")
    .toLocaleUpperCase("pt-PT");

  return (
    <span
      aria-hidden="true"
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-aquamarine text-sm font-bold text-brand-dark-teal"
    >
      {initials || <UserRound size={20} />}
    </span>
  );
}
