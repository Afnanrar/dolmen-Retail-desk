import { ShoppingBag } from 'lucide-react';
import { getBrandConfig } from '@/config/brand';

interface BrandMarkProps {
  inverted?: boolean;
}

export function BrandMark({ inverted = false }: BrandMarkProps) {
  const brand = getBrandConfig();

  return (
    <div
      className="rd-brand"
      style={{ color: inverted ? '#ffffff' : 'var(--ink)' }}
    >
      <div className="rd-mark" aria-hidden="true">
        <ShoppingBag size={20} strokeWidth={1.9} />
      </div>
      <span>
        {brand.appName}
        <span style={{ color: '#58a99a' }}>{brand.accentDot}</span>
      </span>
    </div>
  );
}
