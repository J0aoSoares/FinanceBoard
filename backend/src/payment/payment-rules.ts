import { CardType, PaymentMethodType } from '@prisma/client';

export type FieldRule = 'required' | 'optional' | 'forbidden';

export type PaymentDirection = 'outflow' | 'inflow';

export interface PaymentMethodRule {
  bank: FieldRule;
  cardType: CardType | null;
  installments: boolean;
  checkNumber: boolean;
  directions: PaymentDirection[];
}

const BOTH: PaymentDirection[] = ['outflow', 'inflow'];
const OUTFLOW_ONLY: PaymentDirection[] = ['outflow'];

export const PAYMENT_METHOD_RULES: Record<
  PaymentMethodType,
  PaymentMethodRule
> = {
  BANK_SLIP: {
    bank: 'required',
    cardType: null,
    installments: false,
    checkNumber: false,
    directions: BOTH,
  },
  PIX: {
    bank: 'required',
    cardType: null,
    installments: false,
    checkNumber: false,
    directions: BOTH,
  },
  TRANSFER: {
    bank: 'required',
    cardType: null,
    installments: false,
    checkNumber: false,
    directions: BOTH,
  },
  CREDIT_CARD: {
    bank: 'forbidden',
    cardType: CardType.CREDIT,
    installments: true,
    checkNumber: false,
    directions: OUTFLOW_ONLY,
  },
  DEBIT_CARD: {
    bank: 'required',
    cardType: CardType.DEBIT,
    installments: false,
    checkNumber: false,
    directions: OUTFLOW_ONLY,
  },
  CASH: {
    bank: 'forbidden',
    cardType: null,
    installments: false,
    checkNumber: false,
    directions: BOTH,
  },
  AUTO_DEBIT: {
    bank: 'required',
    cardType: null,
    installments: false,
    checkNumber: false,
    directions: OUTFLOW_ONLY,
  },
  CHECK: {
    bank: 'optional',
    cardType: null,
    installments: false,
    checkNumber: true,
    directions: BOTH,
  },
};

export const MIN_CARD_INSTALLMENTS = 1;
export const MAX_CARD_INSTALLMENTS = 24;
