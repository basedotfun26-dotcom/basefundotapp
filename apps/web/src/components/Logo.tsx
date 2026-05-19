/* eslint-disable @next/next/no-img-element */
// Brand mark used in TopNav and Footer. Uses the official basefun logo PNG.
// Sized via CSS so it scales for both small (24px) and large (48px) usages.

export function Logo({ size = 32, withWordmark = true }: { size?: number; withWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <img
        src="/basefun-logo.png"
        alt="basefun"
        width={size}
        height={size}
        className="block rounded-lg object-cover shadow-glow-base"
        style={{ width: size, height: size }}
      />
      {withWordmark && (
        <span
          className="hidden sm:inline-block font-display font-bold tracking-tight text-white"
          style={{ fontSize: Math.round(size * 0.55) }}
        >
          basefun
        </span>
      )}
    </span>
  );
}
