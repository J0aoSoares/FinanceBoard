import type {
  CardType,
  PaymentDetailsInput,
  PaymentMethod,
  PaymentMethodType,
} from '../api/types';

export type PaymentDirection = 'outflow' | 'inflow';
export type FieldRule = 'required' | 'optional' | 'forbidden';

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
    cardType: 'CREDIT',
    installments: true,
    checkNumber: false,
    directions: OUTFLOW_ONLY,
  },
  DEBIT_CARD: {
    bank: 'required',
    cardType: 'DEBIT',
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
export const NOT_INFORMED_LABEL = 'Não informada';
export const NOT_INFORMED_FILTER = 'none';

export interface PaymentDetailsValues {
  paymentMethodId: string | null;
  bankId: string | null;
  cardId: string | null;
  cardInstallments: number;
  checkNumber: string;
  paymentNote: string;
}

export const emptyPaymentDetails = (
  paymentMethodId: string | null = null,
): PaymentDetailsValues => ({
  paymentMethodId,
  bankId: null,
  cardId: null,
  cardInstallments: 1,
  checkNumber: '',
  paymentNote: '',
});

export const findMethod = (
  methods: PaymentMethod[] | undefined,
  id: string | null | undefined,
) => (id ? methods?.find((method) => method.id === id) : undefined);

export const ruleOf = (method: PaymentMethod | undefined) =>
  method ? PAYMENT_METHOD_RULES[method.type] : null;

export function selectableMethods(
  methods: PaymentMethod[] | undefined,
  direction: PaymentDirection,
  keepId?: string | null,
) {
  return (methods ?? []).filter(
    (method) =>
      PAYMENT_METHOD_RULES[method.type].directions.includes(direction) &&
      (method.isActive || method.id === keepId),
  );
}

export function withMethod(
  values: PaymentDetailsValues,
  method: PaymentMethod | undefined,
  previous: PaymentMethod | undefined,
): PaymentDetailsValues {
  const rule = ruleOf(method);
  const sameCardType =
    Boolean(rule?.cardType) && rule?.cardType === ruleOf(previous)?.cardType;
  return {
    paymentMethodId: method?.id ?? null,
    bankId: rule && rule.bank !== 'forbidden' ? values.bankId : null,
    cardId: sameCardType ? values.cardId : null,
    cardInstallments: rule?.installments ? values.cardInstallments : 1,
    checkNumber: rule?.checkNumber ? values.checkNumber : '',
    paymentNote: values.paymentNote,
  };
}

export function paymentDetailsErrors(
  values: PaymentDetailsValues,
  methods: PaymentMethod[] | undefined,
): Partial<Record<keyof PaymentDetailsValues, string>> {
  const method = findMethod(methods, values.paymentMethodId);
  if (!method) {
    return { paymentMethodId: 'Informe a forma de pagamento' };
  }
  const rule = PAYMENT_METHOD_RULES[method.type];
  const errors: Partial<Record<keyof PaymentDetailsValues, string>> = {};
  if (rule.bank === 'required' && !values.bankId) {
    errors.bankId = `Banco é obrigatório para ${method.name}`;
  }
  if (rule.cardType && !values.cardId) {
    errors.cardId = `Cartão é obrigatório para ${method.name}`;
  }
  if (
    rule.installments &&
    (!Number.isInteger(values.cardInstallments) ||
      values.cardInstallments < MIN_CARD_INSTALLMENTS ||
      values.cardInstallments > MAX_CARD_INSTALLMENTS)
  ) {
    errors.cardInstallments = `Parcelas entre ${MIN_CARD_INSTALLMENTS} e ${MAX_CARD_INSTALLMENTS}`;
  }
  return errors;
}

export function buildPaymentDetails(
  values: PaymentDetailsValues,
  methods: PaymentMethod[] | undefined,
): PaymentDetailsInput {
  const method = findMethod(methods, values.paymentMethodId);
  const rule = ruleOf(method);
  const note = values.paymentNote.trim();
  const check = values.checkNumber.trim();
  return {
    paymentMethodId: values.paymentMethodId!,
    ...(rule && rule.bank !== 'forbidden' && values.bankId
      ? { bankId: values.bankId }
      : {}),
    ...(rule?.cardType && values.cardId ? { cardId: values.cardId } : {}),
    ...(rule?.installments
      ? { cardInstallments: values.cardInstallments }
      : {}),
    ...(rule?.checkNumber && check ? { checkNumber: check } : {}),
    ...(note ? { paymentNote: note } : {}),
  };
}

export function cardLabel(card: { nickname: string; lastFourDigits: string }) {
  return `${card.nickname} •••• ${card.lastFourDigits}`;
}

export function paymentMethodCsvLabel(
  method: Pick<PaymentMethod, 'name'> | null,
) {
  return method?.name ?? NOT_INFORMED_LABEL;
}
