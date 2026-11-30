import { nameKey } from '../../src/common/name-key.util';
import { PrismaService } from '../../src/prisma/prisma.service';

export interface BaseFixtures {
  companyA: string;
  companyB: string;
  projectA: string;
  projectB: string;
  clientA: string;
  clientB: string;
  category: string;
  categoryAlt: string;
  supplier: string;
}

export async function createBaseFixtures(
  prisma: PrismaService,
): Promise<BaseFixtures> {
  const companyA = await prisma.company.create({
    data: { legalName: 'Terraplenagem Teste LTDA', cnpj: '11111111000191' },
  });
  const companyB = await prisma.company.create({
    data: { legalName: 'Transporte Teste LTDA', cnpj: '22222222000172' },
  });
  const clientA = await prisma.client.create({
    data: { name: 'Cliente Alfa', nameKey: nameKey('Cliente Alfa') },
  });
  const clientB = await prisma.client.create({
    data: { name: 'Cliente Beta', nameKey: nameKey('Cliente Beta') },
  });
  const projectA = await prisma.project.create({
    data: {
      name: 'Obra Alfa',
      nameKey: nameKey('Obra Alfa'),
      clientId: clientA.id,
    },
  });
  const projectB = await prisma.project.create({
    data: {
      name: 'Obra Beta',
      nameKey: nameKey('Obra Beta'),
      clientId: clientB.id,
    },
  });
  const category = await prisma.category.create({
    data: { name: 'Combustível', nameKey: nameKey('Combustível') },
  });
  const categoryAlt = await prisma.category.create({
    data: {
      name: 'Locação de Equipamentos',
      nameKey: nameKey('Locação de Equipamentos'),
    },
  });
  const supplier = await prisma.supplier.create({
    data: {
      name: 'Fornecedor Teste',
      nameKey: nameKey('Fornecedor Teste'),
      document: '33333333000153',
    },
  });

  return {
    companyA: companyA.id,
    companyB: companyB.id,
    projectA: projectA.id,
    projectB: projectB.id,
    clientA: clientA.id,
    clientB: clientB.id,
    category: category.id,
    categoryAlt: categoryAlt.id,
    supplier: supplier.id,
  };
}

export const PAYMENT_METHOD_IDS = {
  BANK_SLIP: 'payment_method_bank_slip',
  PIX: 'payment_method_pix',
  TRANSFER: 'payment_method_transfer',
  CREDIT_CARD: 'payment_method_credit_card',
  DEBIT_CARD: 'payment_method_debit_card',
  CASH: 'payment_method_cash',
  AUTO_DEBIT: 'payment_method_auto_debit',
  CHECK: 'payment_method_check',
};

export const CASH = { paymentMethodId: PAYMENT_METHOD_IDS.CASH };

export function dateFromToday(days: number) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function billPayload(
  fixtures: BaseFixtures,
  overrides: Record<string, unknown> = {},
) {
  return {
    documentNumber: 'NF-001',
    description: 'Boleto 001',
    amount: '1000.00',
    issueDate: '2026-06-10',
    dueDate: '2026-07-10',
    companyId: fixtures.companyA,
    projectId: fixtures.projectA,
    categoryId: fixtures.category,
    supplierId: fixtures.supplier,
    ...overrides,
  };
}

export function installmentsPayload(
  fixtures: BaseFixtures,
  overrides: Record<string, unknown> = {},
) {
  return {
    documentNumber: 'NF-100',
    description: 'Compra parcelada',
    totalAmount: '1000.00',
    issueDate: '2026-06-10',
    companyId: fixtures.companyA,
    projectId: fixtures.projectA,
    categoryId: fixtures.category,
    supplierId: fixtures.supplier,
    installments: [
      { label: 'A', dueDate: '2026-07-10', amount: '333.34' },
      { label: 'B', dueDate: '2026-08-10', amount: '333.33' },
      { label: 'C', dueDate: '2026-09-10', amount: '333.33' },
    ],
    ...overrides,
  };
}

export function receivablePayload(
  fixtures: BaseFixtures,
  overrides: Record<string, unknown> = {},
) {
  return {
    number: 'NFS-001',
    description: 'Medição 01',
    clientId: fixtures.clientA,
    grossAmount: '5000.00',
    competence: '2026-06',
    issueDate: '2026-06-05',
    dueDate: '2026-07-05',
    companyId: fixtures.companyA,
    projectId: fixtures.projectA,
    ...overrides,
  };
}
