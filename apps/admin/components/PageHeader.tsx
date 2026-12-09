import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@ctcd/ui/Icon";

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="page-header">
      <div>
        {back && (
          <Link href={back.href} className="crumb">
            <Icon name="arrowLeft" size={14} /> {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="row-wrap">{actions}</div>}
    </div>
  );
}
