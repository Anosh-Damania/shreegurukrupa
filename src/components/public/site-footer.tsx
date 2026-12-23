import Link from "next/link";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import type { CachedSiteSettings, TreeNavItem } from "@/lib/services/catalog-service";

function InstagramIcon({ className, strokeWidth }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth ?? 1.5} className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SiteFooter({ settings, trees }: { settings: CachedSiteSettings; trees: TreeNavItem[] }) {
  const year = new Date().getFullYear();
  const hasContact = settings.contactEmail || settings.contactPhone || settings.address;
  const socials = [
    settings.instagramUrl ? { href: settings.instagramUrl, label: "Instagram", Icon: InstagramIcon } : null,
    settings.facebookUrl ? { href: settings.facebookUrl, label: "Facebook", Icon: GlobeIcon } : null,
  ].filter(Boolean) as Array<{ href: string; label: string; Icon: typeof InstagramIcon }>;

  return (
    <footer className="mt-auto bg-ink text-paper">
      <div className="mx-auto max-w-7xl px-5 pt-16 pb-10 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-3xl sm:text-4xl">{settings.brandName}</p>
            {settings.tagline ? <p className="mt-3 max-w-sm text-sm leading-relaxed text-paper/65">{settings.tagline}</p> : null}
            {socials.length > 0 ? (
              <div className="mt-6 flex items-center gap-3">
                {socials.map(({ href, label, Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-paper/20 text-paper/80 transition-colors hover:border-paper/60 hover:text-paper"
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                  </a>
                ))}
              </div>
            ) : null}
          </div>

          <nav aria-label="Footer collections" className="md:col-span-3">
            <p className="eyebrow text-paper/45">Collections</p>
            <ul className="mt-4 space-y-2.5">
              {trees.map((tree) => (
                <li key={tree.slug}>
                  <Link href={`/${tree.slug}`} className="link-underline text-sm text-paper/85 hover:text-paper">
                    {tree.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/search" className="link-underline text-sm text-paper/85 hover:text-paper">
                  Search
                </Link>
              </li>
            </ul>
          </nav>

          <div className="md:col-span-4">
            <p className="eyebrow text-paper/45">Visit</p>
            {hasContact ? (
              <ul className="mt-4 space-y-3 text-sm text-paper/85">
                {settings.address ? (
                  <li className="flex gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-paper/50" strokeWidth={1.5} aria-hidden />
                    <span className="whitespace-pre-line">{settings.address}</span>
                  </li>
                ) : null}
                {settings.contactPhone ? (
                  <li className="flex gap-3">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-paper/50" strokeWidth={1.5} aria-hidden />
                    <a href={`tel:${settings.contactPhone.replace(/[^\d+]/g, "")}`} className="link-underline">
                      {settings.contactPhone}
                    </a>
                  </li>
                ) : null}
                {settings.contactEmail ? (
                  <li className="flex gap-3">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-paper/50" strokeWidth={1.5} aria-hidden />
                    <a href={`mailto:${settings.contactEmail}`} className="link-underline break-all">
                      {settings.contactEmail}
                    </a>
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-paper/60">Contact details coming soon.</p>
            )}
            {settings.footerNote ? <p className="mt-4 text-xs leading-relaxed text-paper/55">{settings.footerNote}</p> : null}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-paper/12 pt-6 text-xs text-paper/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {settings.brandName}. All rights reserved.
          </p>
          <p className="inline-flex items-center gap-1.5">
            A showcase, not a shop — no online purchasing.
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
          </p>
        </div>
      </div>
    </footer>
  );
}

function GlobeIcon({ className, strokeWidth }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth ?? 1.5} className={className} aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.9 5.6 3.9 9s-1.4 6.4-3.9 9c-2.5-2.6-3.9-5.6-3.9-9S9.5 5.6 12 3Z" />
    </svg>
  );
}
