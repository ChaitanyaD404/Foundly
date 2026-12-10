import React, { useState } from 'react';
import { PackageSearch } from 'lucide-react';

interface ItemImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const ItemImage: React.FC<ItemImageProps> = ({
  src,
  alt,
  className = '',
}) => {
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-forest-soft text-forest/70 border border-border ${className}`}
        role="img"
        aria-label={alt}
      >
        <PackageSearch className="h-6 w-6 mb-1.5 opacity-70" />
        <span className="text-[11px] font-medium px-2 text-center line-clamp-1">
          {alt}
        </span>
      </div>
    );
  }

  const isSvg = src.endsWith('.svg');

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setErrored(true)}
      className={`${isSvg ? 'object-contain bg-ivory' : 'object-cover bg-forest-soft'} ${className}`}
    />
  );
};
