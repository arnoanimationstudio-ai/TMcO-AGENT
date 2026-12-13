import React from 'react';

interface TmcoEmblemProps {
  size?: number;
  className?: string;
}

export const TmcoEmblem: React.FC<TmcoEmblemProps> = ({ size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="10"
        className="fill-slate-900 dark:fill-slate-950 stroke-amber-500/70"
        strokeWidth="2"
      />
      {/* Interlocking logistics corridors */}
      <path
        d="M11 16H37M24 16V35"
        className="stroke-amber-400"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M13 24L20 31M35 24L28 31"
        className="stroke-cyan-400"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="24" cy="16" r="3" className="fill-emerald-400" />
      <circle cx="13" cy="24" r="2.2" className="fill-cyan-300" />
      <circle cx="35" cy="24" r="2.2" className="fill-cyan-300" />
    </svg>
  );
};
