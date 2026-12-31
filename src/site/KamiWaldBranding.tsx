// Reusable Pop Tactile branding & custom vector illustrations for Kami Wald showcase site

export function KamiWaldLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 sm:gap-3 select-none">
      {/* Two tilted tactile mechanical keycaps K (Lime) + W (Lilac) in Fredoka Bold */}
      <span className="relative inline-flex items-center shrink-0" aria-hidden="true">
        <span
          className={`inline-flex items-center justify-center rounded-lg border-[2.5px] border-[#111111] bg-[#D4F755] text-[#111111] shadow-[0_4px_0_var(--kw-shadow)] -rotate-6 font-bold leading-none ${
            compact ? 'w-8 h-8 text-base' : 'w-9 h-9 sm:w-10 sm:h-10 text-lg sm:text-xl'
          }`}
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          K
        </span>
        <span
          className={`inline-flex items-center justify-center rounded-lg border-[2.5px] border-[#111111] bg-[#C4B5FD] text-[#111111] shadow-[0_4px_0_var(--kw-shadow)] rotate-6 -ml-1.5 translate-y-1 font-bold leading-none ${
            compact ? 'w-8 h-8 text-sm' : 'w-9 h-9 sm:w-10 sm:h-10 text-base sm:text-lg'
          }`}
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          W
        </span>
      </span>

      {/* Fredoka Bold wordmark + CRÉATIONS INDÉPENDANTES sub-tag */}
      <span className="flex flex-col items-start leading-none">
        <span
          className={`font-bold tracking-tight text-[var(--kw-ink)] ${
            compact ? 'text-xl' : 'text-2xl sm:text-[26px]'
          }`}
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Kami Wald
        </span>
        <span
          className="mt-1 inline-block rounded-[5px] border-[1.75px] border-[#111111] bg-[#C4B5FD] px-1.5 py-0.5 text-[9.5px] sm:text-[10px] font-bold tracking-[0.07em] text-[#111111] uppercase"
          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
        >
          Créations indépendantes
        </span>
      </span>
    </span>
  );
}

export function HeroMascotIllustration() {
  return (
    <svg
      viewBox="0 0 380 300"
      className="w-full max-w-[360px] h-auto mx-auto block"
      role="img"
      aria-label="Mascotte ordinateur souriante de Kami Wald qui fait signe de la main"
    >
      {/* Tilted lime tactile card */}
      <g transform="rotate(-3 190 150)">
        <rect x="26" y="26" width="332" height="248" rx="28" fill="#111111" />
        <rect
          x="20"
          y="20"
          width="332"
          height="248"
          rx="28"
          fill="#D4F755"
          stroke="#111111"
          strokeWidth="3.2"
        />
      </g>

      {/* Playful doodles */}
      <path
        d="M58 50 L62 38 L66 50 L78 54 L66 58 L62 70 L58 58 L46 54 Z"
        fill="#FF6B35"
        stroke="#111111"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M312 52 C312 43 326 43 326 52 C326 61 312 70 312 70 C312 70 298 61 298 52 C298 43 312 43 312 52 Z"
        fill="#FF6B35"
        stroke="#111111"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="322" cy="224" r="8" fill="#FFD43B" stroke="#111111" strokeWidth="2.5" />
      <rect
        x="48"
        y="214"
        width="16"
        height="16"
        rx="4"
        fill="#C4B5FD"
        stroke="#111111"
        strokeWidth="2.5"
        transform="rotate(14 56 222)"
      />

      {/* Friendly waving retro computer mascot */}
      <g transform="translate(104 52)">
        {/* Left waving arm */}
        <path
          d="M12 108 C-14 96 -22 76 -12 58"
          fill="none"
          stroke="#111111"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <circle cx="-12" cy="54" r="7.5" fill="#FFFFFF" stroke="#111111" strokeWidth="3.2" />

        {/* Right waving arm */}
        <path
          d="M168 108 C196 98 206 76 196 58"
          fill="none"
          stroke="#111111"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <circle cx="196" cy="54" r="7.5" fill="#FFFFFF" stroke="#111111" strokeWidth="3.2" />

        {/* Little feet */}
        <path
          d="M58 176 L58 198 L44 198"
          fill="none"
          stroke="#111111"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M122 176 L122 198 L136 198"
          fill="none"
          stroke="#111111"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Body */}
        <rect x="16" y="16" width="152" height="160" rx="22" fill="#111111" />
        <rect
          x="10"
          y="10"
          width="152"
          height="160"
          rx="22"
          fill="#FFFFFF"
          stroke="#111111"
          strokeWidth="3.5"
        />

        {/* Screen face */}
        <rect
          x="28"
          y="28"
          width="116"
          height="86"
          rx="14"
          fill="#C4B5FD"
          stroke="#111111"
          strokeWidth="3"
        />
        {/* Smiling eyes */}
        <circle cx="64" cy="64" r="6.5" fill="#111111" />
        <circle cx="108" cy="64" r="6.5" fill="#111111" />
        <circle cx="62" cy="62" r="2" fill="#FFFFFF" />
        <circle cx="106" cy="62" r="2" fill="#FFFFFF" />

        {/* Rosy cheeks */}
        <ellipse cx="48" cy="77" rx="7.5" ry="4.5" fill="#FF6B35" opacity="0.7" />
        <ellipse cx="124" cy="77" rx="7.5" ry="4.5" fill="#FF6B35" opacity="0.7" />

        {/* Warm smile */}
        <path
          d="M74 79 Q86 93 98 79"
          fill="none"
          stroke="#111111"
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Disk slot & tactile buttons */}
        <rect x="34" y="132" width="58" height="10" rx="5" fill="#111111" />
        <circle cx="116" cy="137" r="7.5" fill="#FF6B35" stroke="#111111" strokeWidth="2.5" />
        <circle cx="138" cy="137" r="7.5" fill="#D4F755" stroke="#111111" strokeWidth="2.5" />
      </g>
    </svg>
  );
}
