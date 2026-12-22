import { useState } from 'react';

export const SCHOOL_LOGO_SRC = '/src/assets/images/school_logo_emblem_1797926970794.jpg';
export const SCHOOL_HERO_SRC = '/src/assets/images/school_laundry_hero_1797926968857.jpg';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
  xl: 'h-20 w-20',
};

export function BrandMark({ size = 'md', className = '' }: BrandMarkProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${SIZE_MAP[size]} ${className} rounded-xl bg-[#0B1F4B] flex items-center justify-center shrink-0`}
        aria-label="Logo SDIT Cahaya Qurani"
      >
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className="w-3/4 h-3/4"
          aria-hidden="true"
        >
          <polygon
            points="18,3 22.5,9.5 30,9 29.5,16.5 35,21 29.5,25.5 30,33 22.5,32.5 18,39 13.5,32.5 6,33 6.5,25.5 1,21 6.5,16.5 6,9 13.5,9.5"
            transform="scale(0.85) translate(3.1, 0)"
            stroke="#2563EB"
            strokeWidth="2"
          />
          <path d="M18 11c0 0-5 6.2-5 10a5 5 0 0 0 10 0c0-3.8-5-10-5-10z" fill="#FACC15" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={SCHOOL_LOGO_SRC}
      alt="Logo SDIT Cahaya Qurani"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_MAP[size]} ${className} object-contain rounded-lg bg-white shrink-0`}
    />
  );
}
