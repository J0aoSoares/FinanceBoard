import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NfeImportProposal } from '../../api/types.ts';
import {
  billFormValidation,
  buildInstallmentsPayload,
  missingDueDateErrors,
  proposalToFormValues,
} from './bill-form.ts';
import {
  fileError,
  pendingReviews,
  repeatedInQueue,
  reviewWarnings,
  type QueueItem,
} from './nfe-import.ts';

const proposal = (
  overrides: Partial<NfeImportProposal> = {},
): NfeImportProposal => ({
  accessKey: '35261133333333000153550010000012011000012010',
  number: '1201',
  series: '1',
  issueDate: '2026-11-20',
  authorized: true,
  totalAmount: '1000.00',
  description: 'Óleo diesel S10',
  company: { id: 'company', legalName: 'Empresa', cnpj: '11111111000191' },
  supplier: {
    status: 'existing',
    id: 'supplier',
    name: 'Fornecedor',
    document: '33333333000153',
  },
  installments: [
    { label: '001', dueDate: '2026-12-20', amount: '600.00' },
    { label: '002', dueDate: '2027-01-20', amount: '400.00' },
  ],
  warnings: [],
  possibleDuplicates: [],
  ...overrides,
});

describe('importação de NF-e: formulário', () => {
  it('preenche o formulário com a nota e mantém a categoria em aberto', () => {
    const values = proposalToFormValues(proposal());
    assert.equal(values.companyId, 'company');
    assert.equal(values.supplierId, 'supplier');
    assert.equal(values.newSupplier, null);
    assert.equal(values.documentNumber, '1201');
    assert.equal(values.issueDate, '2026-11-20');
    assert.equal(values.totalAmount, '1000.00');
    assert.equal(values.categoryId, null);
    assert.equal(values.labelPattern, 'manual');
    assert.deepEqual(
      values.installments.map((row) => [row.label, row.dueDate, row.amount]),
      [
        ['001', '2026-12-20', '600.00'],
        ['002', '2027-01-20', '400.00'],
      ],
    );
  });

  it('não trava o salvamento quando a soma das duplicatas difere do total', () => {
    const values = proposalToFormValues(proposal({ totalAmount: '1300.00' }));
    assert.equal(values.totalAmount, '');
  });

  it('fornecedor novo dispensa a seleção e vai no payload com a chave', () => {
    const values = proposalToFormValues(
      proposal({
        supplier: {
          status: 'new',
          name: 'Britagem Serra Azul LTDA',
          tradeName: null,
          document: '44556677000186',
        },
      }),
    );
    assert.equal(values.supplierId, null);
    assert.equal(billFormValidation.supplierId(null, values), null);

    const payload = buildInstallmentsPayload({
      ...values,
      categoryId: 'category',
    });
    assert.equal('supplierId' in payload, false);
    assert.deepEqual(payload.newSupplier, {
      name: 'Britagem Serra Azul LTDA',
      document: '44556677000186',
    });
    assert.equal(payload.accessKey, proposal().accessKey);
  });

  it('fornecedor achado pelo nome envia os dados para gravar o CNPJ', () => {
    const values = proposalToFormValues(
      proposal({
        supplier: {
          status: 'matchedByName',
          id: 'supplier',
          name: 'Fornecedor',
          tradeName: null,
          document: '33333333000153',
        },
      }),
    );
    assert.equal(values.supplierId, 'supplier');
    const payload = buildInstallmentsPayload({
      ...values,
      categoryId: 'category',
    });
    assert.deepEqual(payload.newSupplier, {
      name: 'Fornecedor',
      document: '33333333000153',
    });
  });

  it('marca os vencimentos ausentes desde a abertura', () => {
    assert.deepEqual(
      missingDueDateErrors(
        proposal({
          installments: [
            { label: '1', dueDate: null, amount: '500.00' },
            { label: '2', dueDate: '2026-12-01', amount: '500.00' },
          ],
        }),
      ),
      { 'installments.0.dueDate': 'Vencimento obrigatório' },
    );
  });
});

describe('importação de NF-e: fila', () => {
  const item = (id: string, overrides: Partial<QueueItem> = {}): QueueItem => ({
    id,
    fileName: `${id}.xml`,
    status: 'ready',
    proposal: proposal(),
    ...overrides,
  });

  it('recusa no navegador arquivo que não é XML ou passa de 2 MB', () => {
    assert.equal(fileError({ name: 'nota.XML', size: 1000 }), null);
    assert.equal(
      fileError({ name: 'nota.pdf', size: 1000 }),
      'Só arquivos XML da NF-e são aceitos nesta importação',
    );
    assert.equal(
      fileError({ name: 'nota.xml', size: 2 * 1024 * 1024 + 1 }),
      'Arquivo maior que 2 MB',
    );
  });

  it('percebe a mesma nota duas vezes na fila', () => {
    const queue = [item('a'), item('b')];
    assert.equal(repeatedInQueue(queue, queue[1]), true);
    assert.equal(
      repeatedInQueue([item('a', { status: 'failed' }), item('b')], item('b')),
      false,
    );
  });

  it('conta só as notas prontas e não repete o aviso de duplicidade', () => {
    assert.equal(
      pendingReviews([
        item('a'),
        item('b', { status: 'imported' }),
        item('c', { status: 'failed' }),
      ]),
      1,
    );
    assert.deepEqual(
      reviewWarnings(
        proposal({
          warnings: [
            { code: 'POSSIBLE_DUPLICATE', message: 'x' },
            { code: 'NEW_SUPPLIER', message: 'y' },
          ],
        }),
      ).map((warning) => warning.code),
      ['NEW_SUPPLIER'],
    );
  });
});
