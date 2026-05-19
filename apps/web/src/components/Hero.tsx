export function Hero() {
  return (
    <section className="panel relative overflow-hidden p-5 sm:p-8 lg:p-10">
      {/* grid bg */}
      <div className="absolute inset-0 bg-grad-grid bg-grid opacity-[0.18]" />
      <div className="absolute inset-0 bg-grad-hero" />
      <div className="absolute -bottom-12 left-1/2 -translate-x-1/2 w-[180%] h-72 pointer-events-none">
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" className="w-full h-full">
          <defs>
            <linearGradient id="wireG" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#0052FF" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#0052FF" stopOpacity="0" />
            </linearGradient>
          </defs>
          {Array.from({ length: 14 }).map((_, i) => (
            <path key={i} d={`M0 ${40 + i * 12} Q500 ${i * 4} 1000 ${40 + i * 12}`} stroke="url(#wireG)" strokeWidth="0.6" fill="none" />
          ))}
        </svg>
      </div>

      <div className="relative text-center">
        <h1 className="text-2xl xs:text-3xl sm:text-4xl lg:text-5xl font-display font-bold tracking-tight leading-tight">
          Launch coins <span className="text-muted font-normal">/</span> backed by <span className="text-base-400">perps</span>
        </h1>
        <p className="text-soft mt-3 text-[13px] sm:text-sm md:text-base px-2">
          Every token is backed by a real <a className="text-base-400 hover:text-base-300 underline-offset-4 hover:underline" href="https://avantisfi.com" target="_blank" rel="noreferrer">Avantis perpetual</a> on Base.
        </p>
        <p className="text-muted text-[12px] sm:text-sm mt-1 italic px-2">
          Your token pumps even when nobody&apos;s buying — when the underlying moves, your coin moves <span className="text-base-400 not-italic font-semibold">2-5× harder</span>.
        </p>
      </div>
    </section>
  );
}
