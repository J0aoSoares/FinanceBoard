import type {
  Bill,
  BillDuplicate,
  BillDuplicateQuery,
  CreateInstallmentsInput,
  NewSupplierInput,
  NfeImportProposal,
  PaymentDetailsInput,
  PaymentMethodType,
  UpdateBillInput,
} from '../../api/types';
import {
  addMonthsClamped,
  apiDate,
  formatDate,
  monthlyDueDates,
} from '../../lib/date.ts';
import {
  boletoReferenceError,
  formatDigitableLine,
  normalizeBoletoReference,
} from '../../lib/digitable-line.ts';
import {
  alphaLabel,
  duplicatedLabels,
  installmentLabels,
  type LabelPattern,
} from '../../lib/installment-labels.ts';
import {
  compareMoney,
  formatCurrency,
  isCanonicalMoney,
  splitMoney,
  subtractMoney,
  sumMoney,
  type Money,
} from '../../lib/money.ts';

export const MAX_INSTALLMENTS = 60;

export interface InstallmentRow {
  label: string;
  dueDate: string | null;
  amount: Money;
  digitableLine: string;
  paid: boolean;
  paymentDate: string | null;
}

export interface GeneratorSettings {
  count: number;
  firstDueDate: string | null;
  intervalMonths: number;
}

export interface BillFormValues {
  supplierId: string | null;
  documentNumber: string;
  description: string;
  categoryId: string | null;
  companyId: string | null;
  plannedPaymentMethodId: string | null;
  hideDigitableLine: boolean;
  issueDate: string | null;
  totalAmount: Money;
  labelPattern: LabelPattern;
  installments: InstallmentRow[];
  generator: GeneratorSettings;
  accessKey: string | null;
  newSupplier: NewSupplierInput | null;
}

const emptyRow = (label: string): InstallmentRow => ({
  label,
  dueDate: null,
  amount: '',
  digitableLine: '',
  paid: false,
  paymentDate: null,
});

export const emptyBillForm = (companyId?: string): BillFormValues => ({
  supplierId: null,
  documentNumber: '',
  description: '',
  categoryId: null,
  companyId: companyId ?? null,
  plannedPaymentMethodId: null,
  hideDigitableLine: false,
  issueDate: null,
  totalAmount: '',
  labelPattern: 'numeric',
  installments: [emptyRow('1')],
  generator: { count: 2, firstDueDate: null, intervalMonths: 1 },
  accessKey: null,
  newSupplier: null,
});

export const billToFormValues = (bill: Bill): BillFormValues => ({
  ...emptyBillForm(bill.companyId),
  supplierId: bill.supplierId,
  documentNumber: bill.documentNumber ?? '',
  description: bill.description,
  categoryId: bill.categoryId,
  plannedPaymentMethodId: bill.plannedPaymentMethodId,
  hideDigitableLine: hidesDigitableLine(bill.plannedPaymentMethod?.type),
  issueDate: apiDate(bill.issueDate),
  labelPattern: 'manual',
  installments: [
    {
      label: bill.installmentLabel ?? '',
      dueDate: apiDate(bill.dueDate),
      amount: bill.amount,
      digitableLine: bill.digitableLine
        ? formatDigitableLine(bill.digitableLine)
        : '',
      paid: false,
      paymentDate: null,
    },
  ],
});

export function proposalToFormValues(
  proposal: NfeImportProposal,
): BillFormValues {
  const installments = proposal.installments.map((item) => ({
    ...emptyRow(item.label),
    dueDate: item.dueDate,
    amount: item.amount,
  }));
  const sum = installmentsSum(installments);
  const { supplier } = proposal;
  return {
    ...emptyBillForm(proposal.company.id),
    supplierId: supplier.status === 'new' ? null : supplier.id,
    newSupplier:
      supplier.status === 'existing'
        ? null
        : { name: supplier.name, document: supplier.document },
    accessKey: proposal.accessKey,
    documentNumber: proposal.number,
    description: proposal.description,
    issueDate: proposal.issueDate,
    totalAmount:
      sum !== null && compareMoney(sum, proposal.totalAmount) === 0
        ? proposal.totalAmount
        : '',
    labelPattern: 'manual',
    installments,
  };
}

export function missingDueDateErrors(
  proposal: NfeImportProposal,
): Record<string, string> {
  return Object.fromEntries(
    proposal.installments.flatMap((item, index) =>
      item.dueDate
        ? []
        : [[`installments.${index}.dueDate`, 'Vencimento obrigatório']],
    ),
  );
}

export const NO_NF_LABEL = 'Sem NF';

export const nfLabel = (documentNumber: string | null) => {
  const number = documentNumber?.trim();
  if (!number) {
    return NO_NF_LABEL;
  }
  return /^nf/i.test(number) ? number : `NF ${number}`;
};

export const billLabel = (bill: Bill) =>
  bill.installmentLabel && (bill.group?.billCount ?? 1) > 1
    ? `${nfLabel(bill.documentNumber)} · boleto ${bill.installmentLabel}`
    : nfLabel(bill.documentNumber);

const hasTotal = (values: Pick<BillFormValues, 'totalAmount'>) =>
  values.totalAmount.trim() !== '';

export function generateRows(
  values: Pick<BillFormValues, 'generator' | 'labelPattern' | 'totalAmount'>,
  previous: InstallmentRow[],
): InstallmentRow[] {
  const { count, firstDueDate, intervalMonths } = values.generator;
  const labels = installmentLabels(
    values.labelPattern,
    count,
    previous.map((row) => row.label),
  );
  const dueDates = firstDueDate
    ? monthlyDueDates(firstDueDate, count, Math.max(1, intervalMonths))
    : [];
  const amounts =
    hasTotal(values) && isCanonicalMoney(values.totalAmount)
      ? splitMoney(values.totalAmount, count)
      : [];

  return labels.map((label, index) => ({
    label,
    dueDate: dueDates[index] ?? previous[index]?.dueDate ?? null,
    amount: amounts[index] ?? previous[index]?.amount ?? '',
    digitableLine: previous[index]?.digitableLine ?? '',
    paid: previous[index]?.paid ?? false,
    paymentDate: previous[index]?.paymentDate ?? null,
  }));
}

export function nextRow(
  values: Pick<BillFormValues, 'installments' | 'labelPattern' | 'generator'>,
): InstallmentRow {
  const rows = values.installments;
  const label =
    values.labelPattern === 'numeric'
      ? String(rows.length + 1)
      : values.labelPattern === 'alpha'
        ? alphaLabel(rows.length)
        : '';
  const lastDue = rows.at(-1)?.dueDate ?? null;
  return {
    ...emptyRow(label),
    dueDate: lastDue
      ? addMonthsClamped(lastDue, Math.max(1, values.generator.intervalMonths))
      : null,
  };
}

export function relabelRows(
  rows: InstallmentRow[],
  pattern: LabelPattern,
): InstallmentRow[] {
  const labels = installmentLabels(
    pattern,
    rows.length,
    rows.map((row) => row.label),
  );
  return rows.map((row, index) => ({ ...row, label: labels[index] }));
}

export function redistributeAmounts(
  rows: InstallmentRow[],
  total: Money,
): InstallmentRow[] {
  if (!isCanonicalMoney(total) || rows.length === 0) {
    return rows;
  }
  const amounts = splitMoney(total, rows.length);
  return rows.map((row, index) => ({ ...row, amount: amounts[index] }));
}

export function installmentsSum(rows: InstallmentRow[]): Money | null {
  const amounts = rows.map((row) => row.amount);
  return amounts.length > 0 && amounts.every(isCanonicalMoney)
    ? sumMoney(amounts)
    : null;
}

export function totalDifference(
  values: Pick<BillFormValues, 'installments' | 'totalAmount'>,
): Money | null {
  const sum = installmentsSum(values.installments);
  if (
    sum === null ||
    !hasTotal(values) ||
    !isCanonicalMoney(values.totalAmount)
  ) {
    return null;
  }
  return subtractMoney(values.totalAmount, sum);
}

const positiveAmount = (value: string) => {
  if (!isCanonicalMoney(value)) {
    return 'Informe um valor válido';
  }
  return compareMoney(value, '0.00') <= 0
    ? 'O valor deve ser maior que zero'
    : null;
};

const required = (message: string) => (value: string | null) =>
  value && value.trim() !== '' ? null : message;

export const billFormValidation = {
  supplierId: (value: string | null, values: BillFormValues) =>
    values.newSupplier ? null : required('Fornecedor é obrigatório')(value),
  description: required('Descrição é obrigatória'),
  categoryId: required('Categoria é obrigatória'),
  companyId: required('Empresa é obrigatória'),
  totalAmount: (value: string, values: BillFormValues) => {
    if (value.trim() === '') {
      return null;
    }
    const invalid = positiveAmount(value);
    if (invalid) {
      return invalid;
    }
    const difference = totalDifference(values);
    return difference !== null && compareMoney(difference, '0.00') !== 0
      ? `A soma dos boletos difere do valor total em ${formatCurrency(difference.replace('-', ''))}`
      : null;
  },
  installments: {
    label: (value: string, values: BillFormValues) => {
      if (value.trim() === '') {
        return 'Rótulo obrigatório';
      }
      return duplicatedLabels(values.installments.map((row) => row.label)).has(
        value.trim().toLocaleUpperCase('pt-BR'),
      )
        ? 'Rótulo repetido'
        : null;
    },
    dueDate: (value: string | null, values: BillFormValues) => {
      if (!value) {
        return 'Vencimento obrigatório';
      }
      return values.issueDate && value < values.issueDate
        ? 'Vencimento anterior à emissão da NF'
        : null;
    },
    amount: positiveAmount,
    digitableLine: (value: string, values: BillFormValues) =>
      value.trim() === '' || values.hideDigitableLine
        ? null
        : boletoReferenceError(value),
    paymentDate: (
      value: string | null,
      values: BillFormValues,
      path: string,
    ) => {
      const index = Number(path.split('.')[1]);
      return values.installments[index]?.paid && !value
        ? 'Informe a data do pagamento'
        : null;
    },
  },
};

const optionalDigitableLine = (value: string) =>
  value.trim() === '' ? undefined : normalizeBoletoReference(value);

// Número e emissão da NF são opcionais: a nota pode chegar depois do boleto.
function nfFields(values: BillFormValues) {
  const documentNumber = values.documentNumber.trim();
  return {
    documentNumber: documentNumber === '' ? null : documentNumber,
    issueDate: values.issueDate || null,
  };
}

function buildFields(values: BillFormValues) {
  return {
    description: values.description.trim(),
    companyId: values.companyId!,
    categoryId: values.categoryId!,
    ...(values.newSupplier ? {} : { supplierId: values.supplierId! }),
  };
}

export const hidesDigitableLine = (
  type: PaymentMethodType | null | undefined,
) => Boolean(type) && type !== 'BANK_SLIP';

export const hasPaidInstallment = (
  values: Pick<BillFormValues, 'installments'>,
) => values.installments.some((row) => row.paid);

export function buildInstallmentsPayload(
  values: BillFormValues,
  payment: PaymentDetailsInput | null = null,
): CreateInstallmentsInput {
  const { documentNumber, issueDate } = nfFields(values);
  const payload: CreateInstallmentsInput = {
    ...buildFields(values),
    ...(documentNumber ? { documentNumber } : {}),
    ...(issueDate ? { issueDate } : {}),
    ...(values.plannedPaymentMethodId
      ? { plannedPaymentMethodId: values.plannedPaymentMethodId }
      : {}),
    ...(values.newSupplier ? { newSupplier: values.newSupplier } : {}),
    ...(values.accessKey ? { accessKey: values.accessKey } : {}),
    installments: values.installments.map((row) => {
      const installment = {
        label: row.label.trim(),
        dueDate: row.dueDate!,
        amount: row.amount,
      };
      const line = values.hideDigitableLine
        ? undefined
        : optionalDigitableLine(row.digitableLine);
      return {
        ...installment,
        ...(line ? { digitableLine: line } : {}),
        ...(row.paid && row.paymentDate
          ? { paymentDate: row.paymentDate, ...payment }
          : {}),
      };
    }),
  };
  return hasTotal(values)
    ? { ...payload, totalAmount: values.totalAmount }
    : payload;
}

export function buildUpdatePayload(values: BillFormValues): UpdateBillInput {
  const [row] = values.installments;
  return {
    ...buildFields(values),
    ...nfFields(values),
    plannedPaymentMethodId: values.plannedPaymentMethodId,
    amount: row.amount,
    dueDate: row.dueDate!,
    digitableLine: values.hideDigitableLine
      ? null
      : (optionalDigitableLine(row.digitableLine) ?? null),
  };
}

// Boleto já pago só aceita completar os dados da NF.
export function buildNfUpdatePayload(values: BillFormValues): UpdateBillInput {
  return nfFields(values);
}

export function duplicateQueryFor(
  values: Pick<BillFormValues, 'supplierId' | 'documentNumber'>,
  billId?: string,
): BillDuplicateQuery | null {
  const documentNumber = values.documentNumber.trim();
  if (!values.supplierId || documentNumber === '') {
    return null;
  }
  return billId
    ? { supplierId: values.supplierId, documentNumber, excludeBillId: billId }
    : { supplierId: values.supplierId, documentNumber };
}

export function nfIdentityChanged(
  bill: Bill | null,
  values: Pick<BillFormValues, 'supplierId' | 'documentNumber'>,
) {
  if (!bill) {
    return true;
  }
  return (
    bill.supplierId !== values.supplierId ||
    (bill.documentNumber ?? '').trim() !== values.documentNumber.trim()
  );
}

export function duplicateDescription(duplicate: BillDuplicate) {
  const boletos =
    duplicate.billCount === 1 ? '1 boleto' : `${duplicate.billCount} boletos`;
  const issued = duplicate.issueDate
    ? `emitida em ${formatDate(duplicate.issueDate)}, `
    : '';
  return `${nfLabel(duplicate.documentNumber)} — ${issued}lançada em ${formatDate(duplicate.createdAt)} (${boletos}, ${formatCurrency(duplicate.totalAmount)}) · ${duplicate.companyName}`;
}

export const billDeleteBlockedReason = (
  bill: Pick<Bill, 'effectiveStatus'>,
): string | null =>
  bill.effectiveStatus === 'PAID'
    ? 'Boleto pago não pode ser excluído; estorne o pagamento antes'
    : null;

export const groupDeleteBlockedReason = (group: { paidCount: number }) =>
  group.paidCount > 0
    ? 'NF com boleto pago não pode ser excluída; estorne os pagamentos antes'
    : null;
