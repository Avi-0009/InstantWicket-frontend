import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function ProductHeading({ section, title, description, action }: { section?: string; title: string; description?: string; action?: ReactNode }) {
  return <header className="product-heading"><div>{section && <small className="product-kicker">{section}</small>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</header>;
}
export function ProductState({ title, detail, retry, busy }: { title: string; detail?: string; retry?: () => void; busy?: boolean }) {
  return <section className="product-state" role="status" aria-busy={busy}><strong>{title}</strong>{detail && <p>{detail}</p>}{busy && <div className="product-skeleton" aria-hidden="true"><i/><i/><i/></div>}{retry && <button className="product-button" onClick={retry}>Try again</button>}</section>;
}
export function ProductLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="product-link" to={to}>{children}<ArrowUpRight size={15} aria-hidden="true"/></Link>;
}
