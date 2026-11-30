import {
  IconArrowsLeftRight,
  IconBarcode,
  IconBolt,
  IconCash,
  IconCreditCard,
  IconCreditCardPay,
  IconRepeat,
  IconSignature,
  type Icon,
} from '@tabler/icons-react';
import type { PaymentMethodType } from '../api/types';

export const PAYMENT_METHOD_ICONS: Record<PaymentMethodType, Icon> = {
  BANK_SLIP: IconBarcode,
  PIX: IconBolt,
  TRANSFER: IconArrowsLeftRight,
  CREDIT_CARD: IconCreditCard,
  DEBIT_CARD: IconCreditCardPay,
  CASH: IconCash,
  AUTO_DEBIT: IconRepeat,
  CHECK: IconSignature,
};
