import React, { useId } from 'react';

interface SparklineProps {
  color: string;
  variant: 'green' | 'amber' | 'teal';
}

export const Sparkline: React.FC<SparklineProps> = ({ color, variant }) => {
  const gradId = useId();
  const path =
    variant === 'amber'
      ? 'M2 24 L12 18 L20 22 L30 12 L40 16 L50 6 L60 11 L68 3'
      : variant === 'teal'
      ? 'M2 25 L14 21 L24 18 L34 20 L44 13 L54 10 L68 4'
      : 'M2 23 L12 19 L22 14 L32 18 L44 9 L56 12 L68 5';
  const fillPath = `${path} L68 28 L2 28 Z`;

  return (
    <svg viewBox="0 0 70 28" className="w-[74px] h-[30px] shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={fillPath} fill={`url(#${gradId})`} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
