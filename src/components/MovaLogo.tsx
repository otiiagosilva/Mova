import React from 'react';

interface MovaLogoProps {
  variant?: 'light' | 'dark';
  showWordmark?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animateAccent?: boolean;
}

const SIZE_MAP = {
  sm: 28,
  md: 34,
  lg: 44,
  xl: 72,
};

export const MovaLogo: React.FC<MovaLogoProps> = ({
  variant = 'dark',
  showWordmark = true,
  size = 'md',
  animateAccent = false,
}) => {
  const iconPx = SIZE_MAP[size];
  const primaryStroke = variant === 'light' ? '#FFFFFF' : '#0B2D5B';
  const wordmarkColor = variant === 'light' ? 'text-white' : 'text-[#0B2D5B]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Architectural outer frame */}
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="14"
          fill={variant === 'light' ? 'rgba(255,255,255,0.08)' : '#0B2D5B'}
          stroke={variant === 'light' ? 'rgba(255,255,255,0.18)' : '#0B2D5B'}
          strokeWidth="2"
        />
        {/* Geometric M structure */}
        <path
          d="M17 45V21L32 36L47 21V45"
          stroke={variant === 'light' ? primaryStroke : '#FFFFFF'}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Integrated green progression vector on the ascending right peak of the M */}
        <path
          d="M32 36L47 21V31"
          stroke="#20B56B"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={
            animateAccent
              ? {
                  strokeDasharray: 120,
                  strokeDashoffset: 120,
                  animation: 'movaStrokeDraw 0.7s cubic-bezier(0.16, 1, 0.3, 1) 1.8s forwards',
                }
              : undefined
          }
        />
      </svg>

      {showWordmark && (
        <span
          className={`font-bold tracking-[0.18em] leading-none whitespace-nowrap ${wordmarkColor} ${
            size === 'sm'
              ? 'text-base'
              : size === 'md'
              ? 'text-lg'
              : size === 'lg'
              ? 'text-2xl'
              : 'text-3xl'
          }`}
        >
          MOVA
        </span>
      )}
    </div>
  );
};
