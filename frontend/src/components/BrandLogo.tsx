import React from 'react';
import { Link } from 'react-router-dom';

interface BrandLogoProps {
  to?: string;
  showTagline?: boolean;
  size?: 'sm' | 'md';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  to = '/',
  showTagline = false,
  size = 'md',
}) => {
  const iconDim = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2.5 group focus-visible:outline-2 focus-visible:outline-forest rounded-md"
    >
      <span
        className={`${iconDim} relative flex items-center justify-center rounded-lg bg-forest text-ivory transition-transform duration-200 group-hover:scale-[1.03]`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4.5 w-4.5"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 3.5C7.85786 3.5 4.5 6.85786 4.5 11C4.5 15.95 10.6 20.15 11.56 20.78C11.83 20.95 12.17 20.95 12.44 20.78C13.4 20.15 19.5 15.95 19.5 11C19.5 6.85786 16.1421 3.5 12 3.5Z"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <circle cx="12" cy="11" r="2.75" fill="#D9F99D" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`${textSize} font-display font-semibold tracking-tight text-ink`}
        >
          Foundly
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium text-muted tracking-normal">
            Lost. Matched. Reunited.
          </span>
        )}
      </span>
    </Link>
  );
};
