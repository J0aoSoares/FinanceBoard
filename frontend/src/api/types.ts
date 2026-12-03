import type { Money } from '../lib/money';

export type PaymentStatus = 'PENDING' | 'PAID';
export type EffectiveStatus = 'PENDING' | 'PAID' | 'OVERDUE';
export type ProjectStatus = 'ACTIVE' | 'CLOSED';
export type Regime = 'accrual' | 'cash';
export type TaxType = 'INSS' | 'ISS' | 'IRRF' | 'PIS_COFINS_CSLL';

export type PaymentMethodType =
  | 'BANK_SLIP'
  | 'PIX'
  | 'TRANSFER'
  | 'CREDIT_CARD'
  | 'DEBIT_CARD'
  | 'CASH'
  | 'AUTO_DEBIT'
  | 'CHECK';

export type CardType = 'CREDIT' | 'DEBIT';

export type CardBrand =
  'VISA' | 'MASTERCARD' | 'ELO' | 'AMEX' | 'HIPERCARD' | 'OTHER';

export const CARD_TYPE_LABELS: Record<CardType, string> = {
  CREDIT: 'Crédito',
  DEBIT: 'Débito',
};

export const CARD_BRAND_LABELS: Record<CardBrand, string> = {
  VISA: 'Visa',
  MASTERCARD: 'Mastercard',
  ELO: 'Elo',
  AMEX: 'American Express',
  HIPERCARD: 'Hipercard',
  OTHER: 'Outra',
};

export interface PaymentMethod {
  id: string;
  name: string;
  type: PaymentMethodType;
  isActive: boolean;
  sortOrder: number;
}

export interface UpdatePaymentMethodInput {
  name?: string;
  isActive?: boolean;
}

export interface Card {
  id: string;
  nickname: string;
  brand: CardBrand;
  lastFourDigits: string;
  type: CardType;
  isActive: boolean;
  companyId: string;
  issuerBankId: string;
  company: { id: string; legalName: string };
  issuerBank: Bank;
  paymentCount?: number;
}

export interface CardInput {
  nickname: string;
  brand: CardBrand;
  lastFourDigits: string;
  type: CardType;
  issuerBankId: string;
  companyId: string;
  isActive?: boolean;
}

export interface CardFilters {
  companyId?: string;
  type?: CardType;
  activeOnly?: boolean;
}

export interface PaymentDetailsInput {
  paymentMethodId: string;
  bankId?: string;
  cardId?: string;
  cardInstallments?: number;
  checkNumber?: string;
  paymentNote?: string;
}

export interface PaymentFields {
  paymentMethodId: string | null;
  paymentMethod: PaymentMethod | null;
  bankId: string | null;
  bank: Bank | null;
  checkNumber: string | null;
  paymentNote: string | null;
}

export interface PaymentMethodTotalGroup {
  key: string;
  label: string;
  type: PaymentMethodType | null;
  total: Money;
  count: number;
}

export interface PaymentMethodTotals {
  total: Money;
  count: number;
  groups: PaymentMethodTotalGroup[];
}

export interface PaymentMethodFilters {
  paymentMethodId?: string;
}

export type PaymentEntity =
  'bill' | 'receivable' | 'projectBilling' | 'retainageRelease';

export interface AssignPaymentMethodInput extends PaymentDetailsInput {
  entity: PaymentEntity;
  ids: string[];
}

export interface Company {
  id: string;
  legalName: string;
  cnpj: string;
}

export type PersonType = 'COMPANY' | 'INDIVIDUAL';

export type ContactRole =
  'ENGINEER' | 'FINANCE' | 'PURCHASING' | 'ADMINISTRATIVE' | 'OTHER';

export const CONTACT_ROLES: ContactRole[] = [
  'ENGINEER',
  'FINANCE',
  'PURCHASING',
  'ADMINISTRATIVE',
  'OTHER',
];

export const CONTACT_ROLE_LABELS: Record<ContactRole, string> = {
  ENGINEER: 'Engenheiro',
  FINANCE: 'Financeiro',
  PURCHASING: 'Compras',
  ADMINISTRATIVE: 'Administrativo',
  OTHER: 'Outro',
};

export const PERSON_TYPE_LABELS: Record<PersonType, string> = {
  COMPANY: 'Pessoa jurídica',
  INDIVIDUAL: 'Pessoa física',
};

export interface ClientContact {
  id: string;
  clientId: string;
  name: string;
  role: ContactRole;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
}

export interface ClientSummary {
  id: string;
  personType: PersonType;
  name: string;
  tradeName: string | null;
  document: string | null;
  phone: string | null;
  email: string | null;
}

export interface Client extends ClientSummary {
  municipalRegistration: string | null;
  zipCode: string | null;
  street: string | null;
  streetNumber: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  notes: string | null;
  contacts: ClientContact[];
  projectCount: number;
}

export interface ClientListItem extends Client {
  primaryContact: ClientContact | null;
}

export interface ClientDetail extends Client {
  projects: { id: string; name: string; status: ProjectStatus }[];
}

export interface ContactInput {
  id?: string;
  name: string;
  role: ContactRole;
  phone?: string | null;
  email?: string | null;
  isPrimary?: boolean;
}

export interface ClientInput {
  personType?: PersonType;
  name?: string;
  tradeName?: string | null;
  document?: string | null;
  municipalRegistration?: string | null;
  phone?: string | null;
  email?: string | null;
  zipCode?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  complement?: string | null;
  district?: string | null;
  city?: string | null;
  state?: string | null;
  notes?: string | null;
  contacts?: ContactInput[];
}

export interface Project {
  id: string;
  name: string;
  clientId: string;
  client: ClientSummary;
  referenceContactId: string | null;
  referenceContact: ClientContact | null;
  status: ProjectStatus;
  contractNumber: string | null;
  startDate: string | null;
  expectedEndDate: string | null;
  zipCode: string | null;
  street: string | null;
  streetNumber: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  details: string | null;
}

export interface ProjectDetailsInput {
  contractNumber?: string | null;
  startDate?: string | null;
  expectedEndDate?: string | null;
  zipCode?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  complement?: string | null;
  district?: string | null;
  city?: string | null;
  state?: string | null;
  details?: string | null;
}

export interface Category {
  id: string;
  name: string;
}

export interface Supplier {
  id: string;
  name: string;
  document: string | null;
}

export interface BillGroupSummary {
  id: string;
  position: number;
  billCount: number;
  paidCount: number;
  totalAmount: Money;
}

export interface Bill extends PaymentFields {
  id: string;
  documentNumber: string | null;
  description: string;
  digitableLine: string | null;
  installmentLabel: string | null;
  installmentNumber: number | null;
  groupId: string | null;
  group: BillGroupSummary | null;
  amount: Money;
  issueDate: string | null;
  dueDate: string;
  paymentDate: string | null;
  status: PaymentStatus;
  companyId: string;
  projectId: string | null;
  categoryId: string;
  supplierId: string;
  company: Company;
  project: Project | null;
  category: Category;
  supplier: Supplier;
  effectiveStatus: EffectiveStatus;
  plannedPaymentMethodId: string | null;
  plannedPaymentMethod: PaymentMethod | null;
  cardId: string | null;
  card: Card | null;
  cardInstallments: number | null;
}

export interface BillFieldsInput {
  documentNumber?: string;
  description: string;
  issueDate?: string;
  companyId: string;
  projectId?: string;
  categoryId: string;
  supplierId: string;
  plannedPaymentMethodId?: string | null;
}

export interface CreateBillInput
  extends BillFieldsInput, Partial<PaymentDetailsInput> {
  amount: Money;
  dueDate: string;
  digitableLine?: string;
  paymentDate?: string;
}

export type UpdateBillInput = Partial<
  Omit<
    CreateBillInput,
    | 'projectId'
    | 'digitableLine'
    | 'paymentDate'
    | keyof PaymentDetailsInput
    | 'documentNumber'
    | 'issueDate'
  >
> & {
  documentNumber?: string | null;
  issueDate?: string | null;
  projectId?: string | null;
  digitableLine?: string | null;
};

export interface InstallmentInput extends Partial<PaymentDetailsInput> {
  label: string;
  dueDate: string;
  amount: Money;
  digitableLine?: string;
  paymentDate?: string;
}

export interface NewSupplierInput {
  name: string;
  document: string;
}

export interface CreateInstallmentsInput extends Omit<
  BillFieldsInput,
  'supplierId'
> {
  supplierId?: string;
  newSupplier?: NewSupplierInput;
  accessKey?: string;
  totalAmount?: Money;
  installments: InstallmentInput[];
}

export type BillDateBasis = 'issue' | 'due' | 'payment';

export type NfeWarningCode =
  | 'NEW_SUPPLIER'
  | 'SUPPLIER_DOCUMENT_LINKED'
  | 'AMOUNT_MISMATCH'
  | 'MISSING_DUE_DATE'
  | 'POSSIBLE_DUPLICATE'
  | 'NOT_AUTHORIZED';

export type NfeSupplierProposal =
  | { status: 'existing'; id: string; name: string; document: string }
  | {
      status: 'matchedByName';
      id: string;
      name: string;
      tradeName: string | null;
      document: string;
    }
  | {
      status: 'new';
      name: string;
      tradeName: string | null;
      document: string;
    };

export interface NfeImportProposal {
  accessKey: string;
  number: string;
  series: string;
  issueDate: string | null;
  authorized: boolean;
  totalAmount: Money;
  description: string;
  company: { id: string; legalName: string; cnpj: string };
  supplier: NfeSupplierProposal;
  installments: { label: string; dueDate: string | null; amount: Money }[];
  warnings: { code: NfeWarningCode; message: string }[];
  possibleDuplicates: BillDuplicate[];
}

export interface BillDuplicate {
  groupId: string | null;
  documentNumber: string;
  issueDate: string | null;
  createdAt: string;
  companyName: string;
  billCount: number;
  totalAmount: Money;
}

export interface BillDuplicateQuery {
  supplierId: string;
  documentNumber: string;
  excludeBillId?: string;
}

export interface BillFilters extends PaymentMethodFilters {
  cardId?: string;
  companyId?: string;
  projectId?: string;
  categoryId?: string;
  supplierId?: string;
  status?: EffectiveStatus;
  month?: string;
  regime?: Regime;
  dateBasis?: BillDateBasis;
}

export const TAX_TYPE_LABELS: Record<TaxType, string> = {
  INSS: 'INSS',
  ISS: 'ISS',
  IRRF: 'IRRF',
  PIS_COFINS_CSLL: 'PIS/COFINS/CSLL',
};

export const TAX_TYPES: TaxType[] = ['INSS', 'ISS', 'IRRF', 'PIS_COFINS_CSLL'];

export const STATUS_LABELS: Record<EffectiveStatus, string> = {
  PENDING: 'Pendente',
  PAID: 'Pago',
  OVERDUE: 'Vencido',
};

export interface CreateCompanyInput {
  legalName: string;
  cnpj: string;
}

export type UpdateCompanyInput = Partial<CreateCompanyInput>;

export interface CreateProjectInput extends ProjectDetailsInput {
  name: string;
  status?: ProjectStatus;
  clientId?: string;
  client?: ClientInput & { name: string };
  clientChanges?: ClientInput;
  referenceContactId?: string | null;
  newReferenceContact?: ContactInput;
}

export type UpdateProjectInput = Partial<CreateProjectInput>;

export interface CreateSupplierInput {
  name: string;
  document?: string;
}

export type UpdateSupplierInput = Partial<
  Omit<CreateSupplierInput, 'document'>
> & {
  document?: string | null;
};

export interface CreateCategoryInput {
  name: string;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export interface ProjectFilters {
  status?: ProjectStatus;
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  ACTIVE: 'Ativa',
  CLOSED: 'Encerrada',
};

export const PROJECT_STATUSES: ProjectStatus[] = ['ACTIVE', 'CLOSED'];

export interface ReceivableWithholding {
  id: string;
  receivableId: string;
  type: TaxType;
  amount: Money;
}

export interface Receivable extends PaymentFields {
  id: string;
  number: string | null;
  description: string;
  clientId: string;
  client: { id: string; name: string; document: string | null };
  grossAmount: Money;
  netAmount: Money;
  withholdingTotal: Money;
  competence: string;
  issueDate: string;
  dueDate: string;
  receiptDate: string | null;
  status: PaymentStatus;
  companyId: string;
  projectId: string | null;
  company: Company;
  project: Project | null;
  withholdings: ReceivableWithholding[];
  effectiveStatus: EffectiveStatus;
}

export interface WithholdingInput {
  type: TaxType;
  amount: Money;
}

export interface CreateReceivableInput {
  number: string;
  description: string;
  clientId: string;
  grossAmount: Money;
  competence: string;
  issueDate: string;
  dueDate: string;
  companyId: string;
  projectId?: string | null;
  withholdings: WithholdingInput[];
}

export type UpdateReceivableInput = Partial<CreateReceivableInput>;

export type ReceivableDateBasis = 'competence' | 'issue' | 'receipt';

export interface ReceivableFilters extends PaymentMethodFilters {
  companyId?: string;
  projectId?: string;
  clientId?: string;
  status?: EffectiveStatus;
  month?: string;
  regime?: Regime;
  dateBasis?: ReceivableDateBasis;
}

export interface ProjectBillingSummary {
  projectId: string;
  invoiceCount: number;
  receivedCount: number;
  grossInvoiced: Money;
  withholdingTotal: Money;
  netInvoiced: Money;
  received: Money;
  outstanding: Money;
}

export interface ReportPeriodFilters {
  from: string;
  to: string;
  regime?: Regime;
  companyId?: string;
  projectId?: string;
}

interface ReportEcho {
  regime: Regime;
  from: string;
  to: string;
  consolidated: boolean;
}

export interface CashflowMonth {
  month: string;
  inflow: Money;
  inflowGross: Money;
  inflowWithholdings: Money;
  outflow: Money;
  balance: Money;
  accumulatedBalance: Money;
}

export interface CashflowTotals {
  inflow: Money;
  inflowGross: Money;
  inflowWithholdings: Money;
  outflow: Money;
  balance: Money;
}

export interface CashflowMethodRow {
  key: string;
  label: string;
  type: PaymentMethodType | null;
  inflow: Money;
  outflow: Money;
  balance: Money;
}

export interface CashflowReport extends ReportEcho {
  months: CashflowMonth[];
  totals: CashflowTotals;
  byPaymentMethod: CashflowMethodRow[] | null;
}

export interface CashflowFilters extends ReportPeriodFilters {
  groupBy?: 'paymentMethod';
}

export interface CardSpendingFilters {
  from: string;
  to: string;
  companyId?: string;
  cardId?: string;
}

export interface CardSpendingEntry {
  id: string;
  description: string;
  documentNumber: string | null;
  installmentLabel: string | null;
  supplierName: string;
  projectName: string | null;
  amount: Money;
  paymentDate: string;
  cardInstallments: number | null;
  paymentNote: string | null;
}

export interface CardSpendingMonth {
  month: string;
  total: Money;
  count: number;
  entries: CardSpendingEntry[];
}

export interface CardSpendingRow {
  card: Omit<Card, 'companyId' | 'issuerBankId' | 'paymentCount'>;
  total: Money;
  count: number;
  months: CardSpendingMonth[];
}

export interface CardSpendingReport {
  from: string;
  to: string;
  total: Money;
  count: number;
  cards: CardSpendingRow[];
}

export interface BankTotalsFilters {
  from?: string;
  to?: string;
  companyId?: string;
  projectId?: string;
}

export interface BankTotalRow {
  bankId: string;
  bankName: string;
  bankCode: string;
  receivables: Money;
  projectBillings: Money;
  retainageReleases: Money;
  inflow: Money;
  outflow: Money;
  balance: Money;
}

export interface BankTotalsReport {
  banks: BankTotalRow[];
  totals: { inflow: Money; outflow: Money; balance: Money };
}

export interface WithholdingByType {
  type: TaxType;
  amount: Money;
}

export interface WithholdingGroup {
  invoiceCount: number;
  total: Money;
  byType: WithholdingByType[];
}

export interface WithholdingCompany extends WithholdingGroup {
  companyId: string;
  legalName: string;
  cnpj: string;
}

export interface WithholdingProject extends WithholdingGroup {
  projectId: string | null;
  name: string;
}

export interface WithholdingInvoiceDetail {
  id: string;
  number: string | null;
  companyId: string;
  legalName: string;
  cnpj: string;
  projectId: string | null;
  projectName: string | null;
  clientName: string;
  competence: string;
  issueDate: string;
  receiptDate: string | null;
  grossAmount: Money;
  withholdingTotal: Money;
  netAmount: Money;
  amountsByType: Record<TaxType, Money>;
}

export interface WithholdingReport extends ReportEcho {
  companies: WithholdingCompany[];
  projects: WithholdingProject[];
  invoices: WithholdingInvoiceDetail[];
  totals: WithholdingGroup & { grossAmount: Money; netAmount: Money };
}

export interface ProjectRevenue {
  invoiceCount: number;
  grossAmount: Money;
  withholdingTotal: Money;
  netAmount: Money;
}

export interface ProjectCostCategory {
  categoryId: string;
  name: string;
  billCount: number;
  total: Money;
}

export interface ProjectCost {
  billCount: number;
  total: Money;
  byCategory: ProjectCostCategory[];
}

export interface ProjectResultEntry {
  projectId: string | null;
  name: string;
  clientName: string | null;
  status: ProjectStatus | null;
  revenue: ProjectRevenue;
  received: Money;
  outstanding: Money;
  cost: ProjectCost;
  result: Money;
  retainage: ProjectRetainageResult;
}

export interface ProjectRetainageResult {
  withheld: Money;
  released: Money;
  balance: Money;
}

export interface ProjectResultReport extends ReportEcho {
  projects: ProjectResultEntry[];
  administrative: ProjectCost;
  retainageTotals: ProjectRetainageResult;
  unassignedRevenue: {
    revenue: ProjectRevenue;
    received: Money;
    outstanding: Money;
  } | null;
  totals: {
    revenue: ProjectRevenue;
    received: Money;
    outstanding: Money;
    projectCost: Money;
    administrativeCost: Money;
    cost: Money;
    result: Money;
  };
}

export type UserRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResponse extends TokenPair {
  user: User;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  isActive?: boolean;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  role?: UserRole;
  isActive?: boolean;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface ResetPasswordInput {
  newPassword: string;
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador',
  OPERATOR: 'Operador',
  VIEWER: 'Somente leitura',
};

export const USER_ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMIN: 'Acesso total, incluindo a gestão de usuários',
  OPERATOR: 'Cria e edita lançamentos, registra e estorna pagamentos',
  VIEWER: 'Somente leitura — pensado para contabilidade e auditoria',
};

export const USER_ROLES: UserRole[] = ['ADMIN', 'OPERATOR', 'VIEWER'];

export interface Bank {
  id: string;
  name: string;
  code: string;
}

export const PROJECT_BILLING_STATUS_LABELS: Record<EffectiveStatus, string> = {
  PENDING: 'Pendente',
  PAID: 'Paga',
  OVERDUE: 'Vencida',
};

export type ProjectBillingDateBasis = 'due' | 'payment';

export interface ProjectBilling extends PaymentFields {
  id: string;
  number: string;
  amount: Money;
  retainageAmount: Money;
  retainagePercent: string | null;
  netAmount: Money;
  dueDate: string;
  paymentDate: string | null;
  companyId: string;
  projectId: string;
  company: Company;
  project: Project;
  effectiveStatus: EffectiveStatus;
}

export interface CreateProjectBillingInput {
  number: string;
  companyId: string;
  projectId: string;
  amount: Money;
  retainageAmount?: Money;
  retainagePercent?: string;
  dueDate: string;
  paymentDate?: string;
  paymentMethodId?: string;
  bankId?: string;
  checkNumber?: string;
  paymentNote?: string;
}

export type UpdateProjectBillingInput = Partial<
  Omit<
    CreateProjectBillingInput,
    'paymentDate' | 'paymentMethodId' | 'bankId' | 'checkNumber' | 'paymentNote'
  >
>;

export interface ProjectBillingFilters extends PaymentMethodFilters {
  companyId?: string;
  projectId?: string;
  bankId?: string;
  status?: EffectiveStatus;
  month?: string;
  dateBasis?: ProjectBillingDateBasis;
}

export interface ProjectBillingBankTotal {
  bankId: string;
  bankName: string;
  bankCode: string;
  billings: Money;
  retainageReleases: Money;
  total: Money;
}

export interface ProjectBillingTotals {
  billingCount: number;
  paidCount: number;
  invoiced: Money;
  retainage: Money;
  net: Money;
  received: Money;
  outstanding: Money;
  releaseCount: number;
  retainageReleased: Money;
  totalReceived: Money;
  receivedByBank: ProjectBillingBankTotal[];
}

export interface RetainageRelease extends PaymentFields {
  id: string;
  amount: Money;
  returnDate: string;
  projectId: string;
  companyId: string;
  company: Company;
}

export interface CompanyRetainage {
  companyId: string;
  legalName: string;
  withheld: Money;
  released: Money;
  balance: Money;
}

export interface ProjectRetainage {
  projectId: string;
  withheld: Money;
  released: Money;
  balance: Money;
  companies: CompanyRetainage[];
  releases: RetainageRelease[];
}

export interface CreateRetainageReleaseInput extends PaymentDetailsInput {
  projectId: string;
  companyId: string;
  amount: Money;
  returnDate: string;
}
