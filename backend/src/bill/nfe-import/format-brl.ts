import { Prisma } from '@prisma/client';

export function formatBrl(value: Prisma.Decimal): string {
  const [integer, cents] = value.abs().toFixed(2).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${value.isNegative() ? '-' : ''}R$ ${grouped},${cents}`;
}
