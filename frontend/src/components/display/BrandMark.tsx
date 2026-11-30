import { IconCurrencyDollar } from '@tabler/icons-react';
import classes from './BrandMark.module.css';

interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 28 }: BrandMarkProps) {
  return (
    <span
      className={classes.mark}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <IconCurrencyDollar size={Math.round(size * 0.75)} stroke={2.5} />
    </span>
  );
}
