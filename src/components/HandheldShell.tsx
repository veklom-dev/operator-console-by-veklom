import React from 'react';

interface HandheldShellProps {
  children: React.ReactNode;
}

/**
 * Translucent acrylic retro-futuristic hardware chassis (inspired by clear
 * handheld devkits) with faint PCB trace etchings and machined corner screws.
 */
export const HandheldShell: React.FC<HandheldShellProps> = ({ children }) => {
  return (
    <div className="handheld-chassis relative mx-auto max-w-[1400px] overflow-hidden p-4 sm:p-6">
      {/* Subtle translucent PCB trace motif visible through acrylic casing */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        preserveAspectRatio="none"
        viewBox="0 0 1400 900"
      >
        <g
          fill="none"
          stroke="var(--pcb-trace)"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M24 90 H140 L172 122 H340" />
          <path d="M24 114 H116 L154 152 H290" />
          <circle cx="344" cy="122" r="3" />
          <circle cx="294" cy="152" r="3" />
          <path d="M1376 120 H1210 L1176 154 H1060" />
          <path d="M1376 146 H1238 L1200 184 H1112" />
          <circle cx="1056" cy="154" r="3" />
          <circle cx="1108" cy="184" r="3" />
          <path d="M28 790 H188 L220 758 H360" />
          <circle cx="364" cy="758" r="3" />
          <path d="M1372 804 H1180 L1144 768 H980" />
          <circle cx="976" cy="768" r="3" />
        </g>
      </svg>

      {/* Four recessed machined casing screws */}
      <span aria-hidden="true" className="console-screw absolute left-3 top-3 z-20" />
      <span aria-hidden="true" className="console-screw absolute right-3 top-3 z-20" />
      <span aria-hidden="true" className="console-screw absolute bottom-3 left-3 z-20" />
      <span aria-hidden="true" className="console-screw absolute bottom-3 right-3 z-20" />

      <div className="relative z-10">{children}</div>
    </div>
  );
};
