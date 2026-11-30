import { Tooltip } from '@mantine/core';
import type { PaymentMethod, PaymentMethodType } from '../../api/types';
import { PAYMENT_METHOD_ICONS } from '../../lib/payment-method-icons';
import { NOT_INFORMED_LABEL, cardLabel } from '../../lib/payment-methods';
import classes from './PaymentMethodLabel.module.css';

interface PaymentMethodLabelProps {
  method: Pick<PaymentMethod, 'name' | 'type' | 'isActive'> | null;
  paid: boolean;
  card?: { nickname: string; lastFourDigits: string } | null;
  detail?: string | null;
  planned?: Pick<PaymentMethod, 'name' | 'type'> | null;
}

export function PaymentMethodIcon({ type }: { type: PaymentMethodType }) {
  const Icon = PAYMENT_METHOD_ICONS[type];
  return <Icon size={16} className={classes.icon} aria-hidden />;
}

export function PaymentMethodLabel({
  method,
  paid,
  card,
  detail,
  planned,
}: PaymentMethodLabelProps) {
  if (!paid) {
    return planned ? (
      <span className={`${classes.label} ${classes.muted}`}>
        <PaymentMethodIcon type={planned.type} />
        {planned.name} (prevista)
      </span>
    ) : (
      <span className={classes.muted}>—</span>
    );
  }
  if (!method) {
    return <span className={classes.muted}>{NOT_INFORMED_LABEL}</span>;
  }
  const secondary = card ? cardLabel(card) : detail;
  const label = (
    <span>
      <span className={classes.label}>
        <PaymentMethodIcon type={method.type} />
        <span className={method.isActive ? undefined : classes.inactive}>
          {method.name}
        </span>
      </span>
      {secondary && <span className={classes.detail}>{secondary}</span>}
    </span>
  );
  return method.isActive ? (
    label
  ) : (
    <Tooltip label="Forma de pagamento desativada" withArrow>
      {label}
    </Tooltip>
  );
}
