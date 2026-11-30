import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  billDeleteBlockedReason,
  billFormValidation,
  buildInstallmentsPayload,
  buildNfUpdatePayload,
  buildUpdatePayload,
  duplicateDescription,
  duplicateQueryFor,
  emptyBillForm,
  generateRows,
  groupDeleteBlockedReason,
  hasPaidInstallment,
  nextRow,
  nfIdentityChanged,
  totalDifference,
  type BillFormValues,
  nfLabel,
} from './bill-form.ts';

const filled = (overrides: Partial<BillFormValues> = {}): BillFormValues => ({
  ...emptyBillForm('company'),
  supplierId: 'supplier',
  documentNumber: ' NF-555 ',
  description: ' Cimento ',
  categoryId: 'category',
  issueDate: '2026-01-10',
  ...overrides,
});

describe('formulário da NF de boletos', () => {
  it('mostra o prefixo NF só quando o número não começa com ele', () => {
    assert.equal(nfLabel('1088'), 'NF 1088');
    assert.equal(nfLabel('NF-1088'), 'NF-1088');
    assert.equal(nfLabel('nf 77'), 'nf 77');
  });

  it('começa com um boleto, rotulado 1', () => {
    const values = emptyBillForm();
    assert.equal(values.installments.length, 1);
    assert.equal(values.installments[0].label, '1');
  });

  it('gera os boletos dividindo o total e caindo no último dia do mês', () => {
    const rows = generateRows(
      {
        labelPattern: 'alpha',
        totalAmount: '1000.00',
        generator: { count: 3, firstDueDate: '2026-01-31', intervalMonths: 1 },
      },
      [],
    );
    assert.deepEqual(
      rows.map((row) => `${row.label} ${row.dueDate} ${row.amount}`),
      ['A 2026-01-31 333.34', 'B 2026-02-28 333.33', 'C 2026-03-31 333.33'],
    );
  });

  it('sem total, gera as linhas e mantém os valores já digitados', () => {
    const rows = generateRows(
      {
        labelPattern: 'numeric',
        totalAmount: '',
        generator: { count: 2, firstDueDate: '2026-02-10', intervalMonths: 2 },
      },
      [{ label: 'x', dueDate: null, amount: '50.00', digitableLine: '' }],
    );
    assert.deepEqual(
      rows.map((row) => `${row.label} ${row.dueDate} ${row.amount}`),
      ['1 2026-02-10 50.00', '2 2026-04-10 '],
    );
  });

  it('adiciona a próxima linha com o rótulo seguinte e o mês seguinte', () => {
    const values = filled({
      labelPattern: 'alpha',
      installments: [
        {
          label: 'A',
          dueDate: '2026-01-31',
          amount: '10.00',
          digitableLine: '',
        },
      ],
    });
    assert.deepEqual(nextRow(values), {
      label: 'B',
      dueDate: '2026-02-28',
      amount: '',
      digitableLine: '',
      paid: false,
      paymentDate: null,
    });
  });

  it('só compara com o total quando ele foi informado', () => {
    const rows = [
      {
        label: '1',
        dueDate: '2026-02-10',
        amount: '600.00',
        digitableLine: '',
      },
      {
        label: '2',
        dueDate: '2026-03-10',
        amount: '300.00',
        digitableLine: '',
      },
    ];
    assert.equal(
      totalDifference({ installments: rows, totalAmount: '' }),
      null,
    );
    assert.equal(
      totalDifference({ installments: rows, totalAmount: '1000.00' }),
      '100.00',
    );
  });

  it('monta a NF sem total e com a linha digitável só em dígitos', () => {
    const payload = buildInstallmentsPayload(
      filled({
        installments: [
          {
            label: ' 1 ',
            dueDate: '2026-02-10',
            amount: '120.00',
            digitableLine:
              '00190.00009 01234.567897 01234.567897 7 15510000560000',
          },
          {
            label: '2',
            dueDate: '2026-03-10',
            amount: '80.55',
            digitableLine: '',
          },
        ],
      }),
    );
    assert.deepEqual(payload, {
      documentNumber: 'NF-555',
      description: 'Cimento',
      issueDate: '2026-01-10',
      companyId: 'company',
      categoryId: 'category',
      supplierId: 'supplier',
      installments: [
        {
          label: '1',
          dueDate: '2026-02-10',
          amount: '120.00',
          digitableLine: '00190000090123456789701234567897715510000560000',
        },
        { label: '2', dueDate: '2026-03-10', amount: '80.55' },
      ],
    });
  });

  it('aceita número do documento livre e envia a data só dos boletos pagos', () => {
    const payload = buildInstallmentsPayload(
      filled({
        installments: [
          {
            label: '1',
            dueDate: '2026-02-10',
            amount: '120.00',
            digitableLine: ' 1909223 ',
            paid: true,
            paymentDate: '2026-02-09',
          },
          {
            label: '2',
            dueDate: '2026-03-10',
            amount: '80.55',
            digitableLine: '',
            paid: false,
            paymentDate: '2026-03-01',
          },
        ],
      }),
    );
    assert.deepEqual(payload.installments, [
      {
        label: '1',
        dueDate: '2026-02-10',
        amount: '120.00',
        digitableLine: '1909223',
        paymentDate: '2026-02-09',
      },
      { label: '2', dueDate: '2026-03-10', amount: '80.55' },
    ]);
  });

  it('exige a data do pagamento só quando o boleto está marcado como pago', () => {
    const validate = billFormValidation.installments.paymentDate;
    const values = filled({
      installments: [
        {
          label: '1',
          dueDate: '2026-02-10',
          amount: '10.00',
          digitableLine: '',
          paid: true,
          paymentDate: null,
        },
        {
          label: '2',
          dueDate: '2026-03-10',
          amount: '10.00',
          digitableLine: '',
          paid: false,
          paymentDate: null,
        },
      ],
    });
    assert.equal(
      validate(null, values, 'installments.0.paymentDate'),
      'Informe a data do pagamento',
    );
    assert.equal(validate(null, values, 'installments.1.paymentDate'), null);
  });

  it('soma dos boletos acima do total mostra o erro em vez de quebrar a tela', () => {
    const values = filled({
      totalAmount: '1000.00',
      installments: [
        {
          label: '1',
          dueDate: '2026-02-10',
          amount: '700.00',
          digitableLine: '',
          paid: false,
          paymentDate: null,
        },
        {
          label: '2',
          dueDate: '2026-03-10',
          amount: '500.00',
          digitableLine: '',
          paid: false,
          paymentDate: null,
        },
      ],
    });
    assert.equal(totalDifference(values), '-200.00');
    assert.equal(
      billFormValidation.totalAmount(values.totalAmount, values),
      'A soma dos boletos difere do valor total em R$ 200,00',
    );
  });

  it('cadastra boletos sem NF: número e emissão ficam de fora', () => {
    const values = filled({ documentNumber: '  ', issueDate: null });
    assert.equal('documentNumber' in billFormValidation, false);
    const payload = buildInstallmentsPayload(values);
    assert.equal('documentNumber' in payload, false);
    assert.equal('issueDate' in payload, false);
    assert.equal(nfLabel(null), 'Sem NF');
    assert.equal(nfLabel(' '), 'Sem NF');
  });

  it('ao editar, NF em branco é enviada como null para limpar', () => {
    const payload = buildUpdatePayload(
      filled({ documentNumber: '', issueDate: null }),
    );
    assert.equal(payload.documentNumber, null);
    assert.equal(payload.issueDate, null);
  });

  it('boleto pago envia só os dados da NF', () => {
    assert.deepEqual(buildNfUpdatePayload(filled()), {
      documentNumber: 'NF-555',
      issueDate: '2026-01-10',
    });
  });

  it('envia o total quando informado e nunca envia obra', () => {
    const payload = buildInstallmentsPayload(filled({ totalAmount: '200.55' }));
    assert.equal(payload.totalAmount, '200.55');
    assert.equal('projectId' in payload, false);
    assert.equal('projectId' in buildUpdatePayload(filled()), false);
  });

  it('edição de um boleto envia os dados da NF e da linha dele', () => {
    const payload = buildUpdatePayload(
      filled({
        installments: [
          {
            label: 'B',
            dueDate: '2026-02-10',
            amount: '99.90',
            digitableLine: '',
          },
        ],
      }),
    );
    assert.deepEqual(payload, {
      documentNumber: 'NF-555',
      description: 'Cimento',
      issueDate: '2026-01-10',
      companyId: 'company',
      categoryId: 'category',
      supplierId: 'supplier',
      plannedPaymentMethodId: null,
      amount: '99.90',
      dueDate: '2026-02-10',
      digitableLine: null,
    });
  });

  it('forma prevista diferente de boleto descarta a linha digitável', () => {
    const values = filled({
      plannedPaymentMethodId: 'card',
      hideDigitableLine: true,
      installments: [
        {
          label: '1',
          dueDate: '2026-02-10',
          amount: '99.90',
          digitableLine: '00190000090123456789701234567897715510000560000',
          paid: false,
          paymentDate: null,
        },
      ],
    });
    const created = buildInstallmentsPayload(values);
    assert.equal(created.plannedPaymentMethodId, 'card');
    assert.equal('digitableLine' in created.installments[0], false);
    assert.equal(buildUpdatePayload(values).digitableLine, null);
    assert.equal(
      billFormValidation.installments.digitableLine('123', values),
      null,
    );
  });

  it('boleto já pago leva a forma de pagamento junto com a data', () => {
    const values = filled({
      installments: [
        {
          label: '1',
          dueDate: '2026-02-10',
          amount: '50.00',
          digitableLine: '',
          paid: true,
          paymentDate: '2026-02-05',
        },
        {
          label: '2',
          dueDate: '2026-03-10',
          amount: '50.00',
          digitableLine: '',
          paid: false,
          paymentDate: null,
        },
      ],
    });
    assert.equal(hasPaidInstallment(values), true);
    const payload = buildInstallmentsPayload(values, {
      paymentMethodId: 'pix',
      bankId: 'bank',
    });
    assert.deepEqual(payload.installments[0], {
      label: '1',
      dueDate: '2026-02-10',
      amount: '50.00',
      paymentDate: '2026-02-05',
      paymentMethodId: 'pix',
      bankId: 'bank',
    });
    assert.equal('paymentMethodId' in payload.installments[1], false);
  });
});

describe('aviso de NF já cadastrada', () => {
  it('só consulta com fornecedor e número preenchidos', () => {
    assert.equal(duplicateQueryFor(filled({ supplierId: null })), null);
    assert.equal(duplicateQueryFor(filled({ documentNumber: '  ' })), null);
    assert.deepEqual(duplicateQueryFor(filled(), 'bill-1'), {
      supplierId: 'supplier',
      documentNumber: 'NF-555',
      excludeBillId: 'bill-1',
    });
  });

  it('na edição, só pede confirmação se fornecedor ou número mudaram', () => {
    const bill = {
      supplierId: 'supplier',
      documentNumber: 'NF-555',
    } as Parameters<typeof nfIdentityChanged>[0];
    assert.equal(nfIdentityChanged(bill, filled()), false);
    assert.equal(
      nfIdentityChanged(bill, filled({ documentNumber: 'NF-556' })),
      true,
    );
    assert.equal(nfIdentityChanged(null, filled()), true);
  });

  it('descreve a NF encontrada com data, boletos e valor', () => {
    assert.equal(
      duplicateDescription({
        groupId: 'g1',
        documentNumber: '1088',
        issueDate: '2026-09-12T00:00:00.000Z',
        createdAt: '2026-09-15T13:00:00.000Z',
        companyName: 'Terraplenagem',
        billCount: 3,
        totalAmount: '4500.00',
      }),
      'NF 1088 — emitida em 12/09/2026, lançada em 15/09/2026 (3 boletos, R$ 4.500,00) · Terraplenagem',
    );
  });
});

describe('exclusão bloqueada para lançamento pago', () => {
  it('bloqueia boleto pago e NF com algum boleto pago', () => {
    assert.equal(
      billDeleteBlockedReason({ effectiveStatus: 'PAID' }),
      'Boleto pago não pode ser excluído; estorne o pagamento antes',
    );
    assert.equal(billDeleteBlockedReason({ effectiveStatus: 'OVERDUE' }), null);
    assert.equal(
      groupDeleteBlockedReason({ paidCount: 1 }),
      'NF com boleto pago não pode ser excluída; estorne os pagamentos antes',
    );
    assert.equal(groupDeleteBlockedReason({ paidCount: 0 }), null);
  });
});
