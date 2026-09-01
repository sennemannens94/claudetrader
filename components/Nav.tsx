"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/aanbevelingen", label: "Aanbevelingen" },
  { href: "/daytrade", label: "Daytrade" },
  { href: "/paper", label: "Paper Lab" },
  { href: "/backtest", label: "Backtest" },
  { href: "/alerts", label: "Alerts" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/instellingen", label: "Instellingen" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <nav className="border-b border-base-700 bg-base-900/80 backdrop-blur sticky top-0 z-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex h-14 items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-100">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-accent" />
            Crypto Radar
          </Link>
          <div className="flex gap-1 overflow-x-auto text-sm">
            {LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors ${
                    active ? "bg-accent/15 text-accent" : "text-slate-400 hover:bg-base-800 hover:text-slate-100"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
}
