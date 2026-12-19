import Link from "next/link";
import { Icon } from "./Icon";

export function Brand({ name, href = "/", small = false, suffix }: { name: string; href?: string; small?: boolean; suffix?: string }) {
  return (
    <Link href={href} className={small ? "brand brand--sm" : "brand"}>
      <span className="brand__mark">
        <Icon name="music" size={16} stroke={2.2} />
      </span>
      <span>
        {name}
        {suffix && <span className="muted" style={{ fontFamily: "var(--sans)", fontSize: 12, fontWeight: 500, marginLeft: 8 }}>{suffix}</span>}
      </span>
    </Link>
  );
}
