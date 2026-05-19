"use client";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useState } from "react";
import { Logo } from "./Logo";

export function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const onTokenPage = pathname?.startsWith("/t/") ?? false;
  const [q, setQ] = useState("");

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const s = q.trim();
    if (!s) return;
    if (/^0x[a-fA-F0-9]{40}$/.test(s)) router.push(`/t/${s}`);
    else router.push(`/?q=${encodeURIComponent(s)}`);
  }

  function openMarketsDrawer() {
    window.dispatchEvent(new Event("toggle-markets-drawer"));
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[#04050a]/85 backdrop-blur-xl">
      <div className="grid grid-cols-[auto,1fr,auto] items-center gap-2 sm:gap-4 px-3 sm:px-5 h-16">
        {/* Left cluster: drawer toggle (mobile) + logo */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openMarketsDrawer}
            className={`${onTokenPage ? "hidden" : "md:hidden"} inline-flex items-center justify-center w-9 h-9 rounded-md border border-line2 text-soft hover:bg-white/[0.05]`}
            aria-label="Open markets"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <Link href="/" className="flex items-center gap-2.5 group" aria-label="basefun home">
            <span className="block sm:hidden"><Logo size={32} /></span>
            <span className="hidden sm:block"><Logo size={40} /></span>
          </Link>
        </div>

        {/* Search — hidden on tiny screens to keep nav tight */}
        <form onSubmit={onSearch} className="hidden xs:flex justify-center min-w-0">
          <div className="relative w-full max-w-xl">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search altcoins or 0x…"
              className="input pl-10 pr-3 bg-ink-200 border-line2 text-[13px]"
            />
          </div>
        </form>

        {/* Right cluster */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Desktop / tablet: text button */}
          <Link href="/create" className="hidden sm:inline-flex btn-outline btn-sm font-mono uppercase tracking-wider">
            + create
          </Link>
          {/* Mobile: compact icon-only button so it never disappears */}
          <Link
            href="/create"
            className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-line2 text-soft hover:bg-white/[0.05]"
            aria-label="Create token"
            title="Create token"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Link>
          <div translate="no" className="rk-connect">
            <ConnectButton
              label="Connect"
              chainStatus={{ smallScreen: "icon", largeScreen: "icon" }}
              accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
              showBalance={false}
            />
          </div>
        </div>
      </div>
    </header>
  );
}

