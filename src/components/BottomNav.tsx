"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudOff, House, Sun, Wallet } from "lucide-react";

const ITEMS = [
  { href: "/home", en: "Today", hi: "आज", Icon: Sun },
  { href: "/households", en: "Houses", hi: "घर", Icon: House },
  { href: "/incentives", en: "Earnings", hi: "कमाई", Icon: Wallet },
  { href: "/offline", en: "Offline", hi: "ऑफ़लाइन", Icon: CloudOff },
];

/** The ASHA's main navigation, at thumb reach, labelled in both languages. */
export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-safe backdrop-blur-md">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {ITEMS.map(({ href, en, hi, Icon }) => {
          const active = path === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 pt-2 text-xs ${active ? "font-bold text-brand-700" : "text-ink-faint"}`}
              >
                <span className={`grid h-8 w-14 place-items-center rounded-full transition ${active ? "bg-brand-100" : ""}`}>
                  <Icon className="h-5 w-5" aria-hidden strokeWidth={active ? 2.5 : 2} />
                </span>
                <span>{en}</span>
                <span className="text-[11px] leading-none">{hi}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
