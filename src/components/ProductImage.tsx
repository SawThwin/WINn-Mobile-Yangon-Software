import { useState } from 'react';
import { Headphones, Smartphone } from 'lucide-react';
import { PRODUCT_IMAGES } from '../lib/format';
import type { ProductCategory, ProductImageKey } from '../types/shop';

interface ProductImageProps {
  imageKey: ProductImageKey;
  alt: string;
  category?: ProductCategory;
  className?: string;
}

export function ProductImage({
  imageKey,
  alt,
  category = 'phone',
  className = 'w-full h-full object-cover',
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const src = PRODUCT_IMAGES[imageKey] ?? PRODUCT_IMAGES.iphone;

  if (failed || !src) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F1F3F6] text-slate-400">
        {category === 'accessory' ? (
          <Headphones className="h-8 w-8 stroke-[1.5]" aria-hidden="true" />
        ) : (
          <Smartphone className="h-8 w-8 stroke-[1.5]" aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
