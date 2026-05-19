import Link from "next/link";

export function StatusBar() {
  return (
    <div className="border-t border-line bg-ink-100/80 backdrop-blur-xl">
      <div className="flex items-center justify-between px-3 sm:px-5 h-9 text-[11px]">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <Link href="/whitepaper" className="text-muted hover:text-white shrink-0">Whitepaper ↗</Link>
          <span className="hidden sm:flex items-center gap-1.5 text-muted shrink-0">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-success animate-pulseDot" />
            Base mainnet
          </span>
        </div>
        <div className="flex items-center gap-3 text-muted">
          <a href="https://github.com/basedotfun26-dotcom/basefundotapp" target="_blank" rel="noreferrer" className="hover:text-white" aria-label="GitHub">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.2.8-.6v-2.3c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.2-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2 1-.3 2-.4 3-.4s2 .1 3 .4c2.3-1.5 3.3-1.2 3.3-1.2.7 1.6.2 2.8.1 3.1.8.9 1.2 1.9 1.2 3.2 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1 .8 2.1v3.1c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" /></svg>
          </a>
          <a href="https://x.com/basefundotapp" target="_blank" rel="noreferrer" className="hover:text-white" aria-label="X">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2H21l-6.52 7.45L22 22h-6.787l-4.78-6.27L4.8 22H2.044l6.965-7.96L2 2h6.93l4.32 5.71L18.244 2Zm-2.38 18h1.86L8.21 4H6.27l9.594 16Z" /></svg>
          </a>
          <a href="https://t.me/basefunapp" target="_blank" rel="noreferrer" className="hover:text-white" aria-label="Telegram">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.24 3.64 11.95c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" /></svg>
          </a>
        </div>
      </div>
    </div>
  );
}
