import { PaymentMethod, PaymentMethodType, Prisma } from '@prisma/client';

export const NO_PAYMENT_METHOD_KEY = 'none';
export const PENDING_KEY = 'pending';

export interface PaymentTotalsRow {
  amount: Prisma.Decimal;
  paid: boolean;
  paymentMethod: PaymentMethod | null;
}

interface Group {
  key: string;
  label: string;
  type: PaymentMethodType | null;
  sortOrder: number;
  total: Prisma.Decimal;
  count: number;
}

export function paymentMethodTotals(rows: PaymentTotalsRow[]) {
  const groups = new Map<string, Group>();
  const entry = (
    key: string,
    label: string,
    type: PaymentMethodType | null,
    sortOrder: number,
  ) => {
    const group = groups.get(key) ?? {
      key,
      label,
      type,
      sortOrder,
      total: new Prisma.Decimal(0),
      count: 0,
    };
    groups.set(key, group);
    return group;
  };

  let total = new Prisma.Decimal(0);
  for (const row of rows) {
    total = total.plus(row.amount);
    const group = !row.paid
      ? entry(PENDING_KEY, 'Em aberto', null, Number.MAX_SAFE_INTEGER)
      : row.paymentMethod
        ? entry(
            row.paymentMethod.id,
            row.paymentMethod.name,
            row.paymentMethod.type,
            row.paymentMethod.sortOrder,
          )
        : entry(
            NO_PAYMENT_METHOD_KEY,
            'Não informada',
            null,
            Number.MAX_SAFE_INTEGER - 1,
          );
    group.total = group.total.plus(row.amount);
    group.count += 1;
  }

  return {
    total: total.toFixed(2),
    count: rows.length,
    groups: [...groups.values()]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((group) => ({
        key: group.key,
        label: group.label,
        type: group.type,
        total: group.total.toFixed(2),
        count: group.count,
      })),
  };
}
