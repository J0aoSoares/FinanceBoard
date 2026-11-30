import { UserRole } from '@prisma/client';
import {
  TestContext,
  closeTestApp,
  createTestApp,
  resetDatabase,
} from './helpers/test-app';
import { AuthClient, authClient, loginAs } from './helpers/auth';
import {
  BaseFixtures,
  PAYMENT_METHOD_IDS,
  billPayload,
  createBaseFixtures,
  receivablePayload,
} from './helpers/fixtures';

const METHOD = PAYMENT_METHOD_IDS;
const money = (value: string) => Number(value).toFixed(2);
const BANK_SLIP_LINE = '00190000090123456789701234567897715510000560000';

describe('Formas de pagamento', () => {
  let context: TestContext;
  let admin: AuthClient;
  let viewer: AuthClient;
  let fixtures: BaseFixtures;
  let itau: string;
  let santander: string;

  beforeAll(async () => {
    context = await createTestApp();
    admin = authClient(
      context.app,
      (await loginAs(context.app, UserRole.ADMIN)).accessToken,
    );
    viewer = authClient(
      context.app,
      (await loginAs(context.app, UserRole.VIEWER)).accessToken,
    );
    const byCode = async (code: string) =>
      (await context.prisma.bank.findUniqueOrThrow({ where: { code } })).id;
    itau = await byCode('341');
    santander = await byCode('033');
  });

  beforeEach(async () => {
    await resetDatabase(context.prisma);
    fixtures = await createBaseFixtures(context.prisma);
  });

  afterEach(async () => {
    await context.prisma.paymentMethod.updateMany({
      data: { isActive: true },
    });
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  const server = () => context.client;

  const createCard = async (overrides: Record<string, unknown> = {}) =>
    (
      await server()
        .post('/cards')
        .send({
          nickname: 'Corporativo Itaú',
          brand: 'VISA',
          lastFourDigits: '4321',
          type: 'CREDIT',
          issuerBankId: itau,
          companyId: fixtures.companyA,
          ...overrides,
        })
        .expect(201)
    ).body;

  const createBill = async (overrides: Record<string, unknown> = {}) =>
    (
      await server()
        .post('/bills')
        .send(billPayload(fixtures, overrides))
        .expect(201)
    ).body;

  const pay = (billId: string, body: Record<string, unknown>) =>
    server()
      .post(`/bills/${billId}/payment`)
      .send({ paymentDate: '2026-07-08', ...body });

  describe('cadastro de formas (/payment-methods)', () => {
    it('lista as oito formas na ordem e filtra as ativas', async () => {
      const all = await server().get('/payment-methods').expect(200);
      expect(all.body.map((method: { type: string }) => method.type)).toEqual([
        'BANK_SLIP',
        'PIX',
        'TRANSFER',
        'CREDIT_CARD',
        'DEBIT_CARD',
        'CASH',
        'AUTO_DEBIT',
        'CHECK',
      ]);

      await admin
        .patch(`/payment-methods/${METHOD.CHECK}`)
        .send({ isActive: false })
        .expect(200);
      const active = await server()
        .get('/payment-methods?activeOnly=true')
        .expect(200);
      expect(active.body).toHaveLength(7);
      expect(
        active.body.some(
          (method: { id: string }) => method.id === METHOD.CHECK,
        ),
      ).toBe(false);
    });

    it('só ADMIN altera formas de pagamento', async () => {
      await server()
        .patch(`/payment-methods/${METHOD.PIX}`)
        .send({ isActive: false })
        .expect(403);
      await viewer
        .patch(`/payment-methods/${METHOD.PIX}`)
        .send({ isActive: false })
        .expect(403);
      await viewer.get('/payment-methods').expect(200);
    });
  });

  describe('cadastro de cartões (/cards)', () => {
    it('OPERATOR cadastra cartão e VIEWER só consulta', async () => {
      const card = await createCard();
      expect(card).toMatchObject({
        nickname: 'Corporativo Itaú',
        lastFourDigits: '4321',
        type: 'CREDIT',
        issuerBank: { id: itau },
        company: { id: fixtures.companyA },
      });
      await viewer
        .post('/cards')
        .send({
          nickname: 'X',
          brand: 'VISA',
          lastFourDigits: '1111',
          type: 'DEBIT',
          issuerBankId: itau,
          companyId: fixtures.companyA,
        })
        .expect(403);
      const list = await viewer.get('/cards').expect(200);
      expect(list.body).toHaveLength(1);
    });

    it('aceita exatamente 4 dígitos nos últimos dígitos', async () => {
      for (const lastFourDigits of ['123', '12345', '12a4', '1234 ', '']) {
        const response = await server()
          .post('/cards')
          .send({
            nickname: 'Cartão',
            brand: 'ELO',
            lastFourDigits,
            type: 'CREDIT',
            issuerBankId: itau,
            companyId: fixtures.companyA,
          })
          .expect(400);
        expect(response.body.message).toContain(
          'Informe exatamente os 4 últimos dígitos do cartão',
        );
      }
    });

    it('não aceita número completo, validade nem CVV', async () => {
      const response = await server()
        .post('/cards')
        .send({
          nickname: 'Cartão',
          brand: 'VISA',
          lastFourDigits: '4321',
          type: 'CREDIT',
          issuerBankId: itau,
          companyId: fixtures.companyA,
          number: '4111111111114321',
          expiry: '12/30',
          cvv: '123',
        })
        .expect(400);
      expect(response.body.message).toEqual(
        expect.arrayContaining([
          'property number should not exist',
          'property expiry should not exist',
          'property cvv should not exist',
        ]),
      );
    });

    it('recusa excluir cartão usado e permite desativar', async () => {
      const card = await createCard();
      const bill = await createBill();
      await pay(bill.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: card.id,
      }).expect(200);

      const refused = await server().delete(`/cards/${card.id}`).expect(409);
      expect(refused.body.message).toBe(
        'Cartão já usado em pagamentos não pode ser excluído; desative-o',
      );
      await server()
        .patch(`/cards/${card.id}`)
        .send({ isActive: false })
        .expect(200);
    });
  });

  describe('campos obrigatórios por forma', () => {
    it('registra pagamento de boleto com cada forma e seus campos', async () => {
      const credit = await createCard();
      const debit = await createCard({
        nickname: 'Débito Itaú',
        lastFourDigits: '9876',
        type: 'DEBIT',
      });
      const cases: [
        string,
        Record<string, unknown>,
        Record<string, unknown>,
      ][] = [
        [METHOD.BANK_SLIP, { bankId: itau }, { bankId: itau }],
        [METHOD.PIX, { bankId: itau }, { bankId: itau }],
        [METHOD.TRANSFER, { bankId: santander }, { bankId: santander }],
        [
          METHOD.CREDIT_CARD,
          { cardId: credit.id, cardInstallments: 3 },
          { cardId: credit.id, cardInstallments: 3, bankId: null },
        ],
        [
          METHOD.DEBIT_CARD,
          { cardId: debit.id, bankId: itau },
          { cardId: debit.id, bankId: itau, cardInstallments: null },
        ],
        [METHOD.CASH, {}, { bankId: null, cardId: null }],
        [METHOD.AUTO_DEBIT, { bankId: itau }, { bankId: itau }],
        [
          METHOD.CHECK,
          { checkNumber: '000123' },
          { checkNumber: '000123', bankId: null },
        ],
        [
          METHOD.CHECK,
          { checkNumber: '000124', bankId: itau },
          { checkNumber: '000124', bankId: itau },
        ],
      ];

      for (const [paymentMethodId, fields, expected] of cases) {
        const bill = await createBill();
        const paid = await pay(bill.id, {
          paymentMethodId,
          paymentNote: 'E2E123',
          ...fields,
        }).expect(200);
        expect(paid.body).toMatchObject({
          status: 'PAID',
          paymentMethodId,
          paymentNote: 'E2E123',
          ...expected,
        });
        expect(paid.body.paymentMethod.id).toBe(paymentMethodId);
      }
    });

    it('crédito sem parcelas grava 1 parcela e recusa fora de 1 a 24', async () => {
      const credit = await createCard();
      const bill = await createBill();
      for (const cardInstallments of [0, 25]) {
        await pay(bill.id, {
          paymentMethodId: METHOD.CREDIT_CARD,
          cardId: credit.id,
          cardInstallments,
        }).expect(400);
      }
      const paid = await pay(bill.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: credit.id,
      }).expect(200);
      expect(paid.body.cardInstallments).toBe(1);
    });

    it('recusa campo obrigatório ausente para a forma', async () => {
      const bill = await createBill();
      const cases: [Record<string, unknown>, string][] = [
        [{}, 'Forma de pagamento é obrigatória'],
        [{ paymentMethodId: METHOD.PIX }, 'Banco é obrigatório para PIX'],
        [
          { paymentMethodId: METHOD.BANK_SLIP },
          'Banco é obrigatório para Boleto',
        ],
        [
          { paymentMethodId: METHOD.TRANSFER },
          'Banco é obrigatório para Transferência (TED/DOC)',
        ],
        [
          { paymentMethodId: METHOD.AUTO_DEBIT },
          'Banco é obrigatório para Débito automático',
        ],
        [
          { paymentMethodId: METHOD.CREDIT_CARD },
          'Cartão é obrigatório para Cartão de crédito',
        ],
        [
          { paymentMethodId: METHOD.DEBIT_CARD, bankId: itau },
          'Cartão é obrigatório para Cartão de débito',
        ],
        [
          { paymentMethodId: 'inexistente' },
          'Forma de pagamento informada não existe',
        ],
      ];
      for (const [body, message] of cases) {
        const response = await pay(bill.id, body).expect(400);
        expect(
          Array.isArray(response.body.message)
            ? response.body.message
            : [response.body.message],
        ).toContain(message);
      }
      const unchanged = await server().get(`/bills/${bill.id}`).expect(200);
      expect(unchanged.body.status).toBe('PENDING');
    });

    it('recusa campo que não se aplica à forma', async () => {
      const credit = await createCard();
      const debit = await createCard({ lastFourDigits: '9876', type: 'DEBIT' });
      const bill = await createBill();
      const cases: [Record<string, unknown>, string][] = [
        [
          { paymentMethodId: METHOD.CASH, bankId: itau },
          'Banco não se aplica a Dinheiro',
        ],
        [
          {
            paymentMethodId: METHOD.CREDIT_CARD,
            cardId: credit.id,
            bankId: itau,
          },
          'Banco não se aplica a Cartão de crédito',
        ],
        [
          { paymentMethodId: METHOD.PIX, bankId: itau, cardId: credit.id },
          'Cartão não se aplica a PIX',
        ],
        [
          {
            paymentMethodId: METHOD.DEBIT_CARD,
            bankId: itau,
            cardId: debit.id,
            cardInstallments: 2,
          },
          'Parcelas só se aplicam a cartão de crédito, não a Cartão de débito',
        ],
        [
          { paymentMethodId: METHOD.PIX, bankId: itau, checkNumber: '123' },
          'Número do cheque só se aplica a cheque, não a PIX',
        ],
        [
          { paymentMethodId: METHOD.CASH, cardInstallments: 2 },
          'Parcelas só se aplicam a cartão de crédito, não a Dinheiro',
        ],
      ];
      for (const [body, message] of cases) {
        const response = await pay(bill.id, body).expect(400);
        expect(response.body.message).toBe(message);
      }
    });

    it('recusa cartão de tipo errado para a forma', async () => {
      const credit = await createCard();
      const debit = await createCard({
        nickname: 'Débito Itaú',
        lastFourDigits: '9876',
        type: 'DEBIT',
      });
      const bill = await createBill();

      const withDebit = await pay(bill.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: debit.id,
      }).expect(400);
      expect(withDebit.body.message).toBe(
        'Cartão de crédito exige um cartão de crédito; o cartão Débito Itaú é de débito',
      );

      const withCredit = await pay(bill.id, {
        paymentMethodId: METHOD.DEBIT_CARD,
        cardId: credit.id,
        bankId: itau,
      }).expect(400);
      expect(withCredit.body.message).toBe(
        'Cartão de débito exige um cartão de débito; o cartão Corporativo Itaú é de crédito',
      );
    });

    it('recusa cartão de outra empresa', async () => {
      const otherCompanyCard = await createCard({
        companyId: fixtures.companyB,
      });
      const bill = await createBill();
      const response = await pay(bill.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: otherCompanyCard.id,
      }).expect(400);
      expect(response.body.message).toBe(
        'O cartão Corporativo Itaú pertence a outra empresa',
      );
    });

    it('recusa cartão inativo em novo pagamento', async () => {
      const card = await createCard({ isActive: false });
      const bill = await createBill();
      const response = await pay(bill.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: card.id,
      }).expect(400);
      expect(response.body.message).toBe('Cartão inativo: Corporativo Itaú');
    });

    it('recebimentos aceitam só formas de entrada', async () => {
      const card = await createCard();
      const receivable = (
        await server()
          .post('/receivables')
          .send(receivablePayload(fixtures))
          .expect(201)
      ).body;
      const receive = (body: Record<string, unknown>) =>
        server()
          .post(`/receivables/${receivable.id}/receipt`)
          .send({ receiptDate: '2026-07-02', ...body });

      for (const [body, message] of [
        [
          { paymentMethodId: METHOD.CREDIT_CARD, cardId: card.id },
          'Cartão de crédito não é aceito em recebimentos',
        ],
        [
          { paymentMethodId: METHOD.AUTO_DEBIT, bankId: itau },
          'Débito automático não é aceito em recebimentos',
        ],
        [
          { paymentMethodId: METHOD.PIX, bankId: itau, cardId: card.id },
          'Cartão não se aplica a PIX',
        ],
      ] as [Record<string, unknown>, string][]) {
        const response = await receive(body).expect(400);
        expect(
          Array.isArray(response.body.message)
            ? response.body.message
            : [response.body.message],
        ).toContain(message);
      }

      const received = await receive({
        paymentMethodId: METHOD.PIX,
        bankId: itau,
        paymentNote: 'E2E-PIX-1',
      }).expect(200);
      expect(received.body).toMatchObject({
        status: 'PAID',
        paymentMethodId: METHOD.PIX,
        bankId: itau,
        paymentNote: 'E2E-PIX-1',
        bank: { id: itau },
      });
    });

    it('devolução de caução em dinheiro não tem banco', async () => {
      await server()
        .post('/project-billings')
        .send({
          number: 'FAT-1',
          companyId: fixtures.companyA,
          projectId: fixtures.projectA,
          amount: '1000.00',
          retainageAmount: '100.00',
          dueDate: '2026-06-15',
        })
        .expect(201);
      const release = (body: Record<string, unknown>) =>
        server()
          .post('/retainage-releases')
          .send({
            projectId: fixtures.projectA,
            companyId: fixtures.companyA,
            amount: '50.00',
            returnDate: '2026-06-20',
            ...body,
          });

      const withBank = await release({
        paymentMethodId: METHOD.CASH,
        bankId: itau,
      }).expect(400);
      expect(withBank.body.message).toBe('Banco não se aplica a Dinheiro');

      const created = await release({ paymentMethodId: METHOD.CASH }).expect(
        201,
      );
      expect(created.body).toMatchObject({
        paymentMethodId: METHOD.CASH,
        bankId: null,
      });
    });
  });

  describe('estorno', () => {
    it('limpa data, forma, banco, cartão, parcelas, cheque e observação', async () => {
      const credit = await createCard();
      const byCard = await createBill();
      await pay(byCard.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: credit.id,
        cardInstallments: 6,
        paymentNote: 'compra parcelada',
      }).expect(200);
      const byCheck = await createBill();
      await pay(byCheck.id, {
        paymentMethodId: METHOD.CHECK,
        bankId: itau,
        checkNumber: '998877',
        paymentNote: 'cheque nominal',
      }).expect(200);

      const cleared = {
        status: 'PENDING',
        paymentDate: null,
        paymentMethodId: null,
        bankId: null,
        cardId: null,
        cardInstallments: null,
        checkNumber: null,
        paymentNote: null,
      };
      for (const bill of [byCard, byCheck]) {
        const reverted = await server()
          .delete(`/bills/${bill.id}/payment`)
          .expect(200);
        expect(reverted.body).toMatchObject(cleared);
      }

      const receivable = (
        await server()
          .post('/receivables')
          .send(receivablePayload(fixtures))
          .expect(201)
      ).body;
      await server()
        .post(`/receivables/${receivable.id}/receipt`)
        .send({
          receiptDate: '2026-07-02',
          paymentMethodId: METHOD.CHECK,
          bankId: itau,
          checkNumber: '1',
          paymentNote: 'x',
        })
        .expect(200);
      const revertedReceipt = await server()
        .delete(`/receivables/${receivable.id}/receipt`)
        .expect(200);
      expect(revertedReceipt.body).toMatchObject({
        receiptDate: null,
        paymentMethodId: null,
        bankId: null,
        checkNumber: null,
        paymentNote: null,
      });

      const billing = (
        await server()
          .post('/project-billings')
          .send({
            number: 'FAT-2',
            companyId: fixtures.companyA,
            projectId: fixtures.projectA,
            amount: '1000.00',
            dueDate: '2026-06-15',
            paymentDate: '2026-06-20',
            paymentMethodId: METHOD.TRANSFER,
            bankId: itau,
            paymentNote: 'TED 1',
          })
          .expect(201)
      ).body;
      const revertedBilling = await server()
        .delete(`/project-billings/${billing.id}/payment`)
        .expect(200);
      expect(revertedBilling.body).toMatchObject({
        paymentDate: null,
        paymentMethodId: null,
        bankId: null,
        checkNumber: null,
        paymentNote: null,
      });
    });
  });

  describe('forma inativa', () => {
    it('é recusada em novo pagamento e preservada no lançamento antigo', async () => {
      const old = await createBill();
      await pay(old.id, { paymentMethodId: METHOD.CHECK }).expect(200);

      await admin
        .patch(`/payment-methods/${METHOD.CHECK}`)
        .send({ isActive: false })
        .expect(200);

      const fresh = await createBill();
      const refused = await pay(fresh.id, {
        paymentMethodId: METHOD.CHECK,
      }).expect(400);
      expect(refused.body.message).toBe('Forma de pagamento inativa: Cheque');

      const kept = await server().get(`/bills/${old.id}`).expect(200);
      expect(kept.body.paymentMethod).toMatchObject({
        id: METHOD.CHECK,
        isActive: false,
      });
      const listed = await server()
        .get(`/bills?paymentMethodId=${METHOD.CHECK}`)
        .expect(200);
      expect(listed.body.map((bill: { id: string }) => bill.id)).toEqual([
        old.id,
      ]);
    });
  });

  describe('forma prevista no boleto', () => {
    it('aceita linha digitável só quando a prevista é Boleto', async () => {
      const asBankSlip = await createBill({
        plannedPaymentMethodId: METHOD.BANK_SLIP,
        digitableLine: BANK_SLIP_LINE,
      });
      expect(asBankSlip.plannedPaymentMethod.type).toBe('BANK_SLIP');

      const refused = await server()
        .post('/bills')
        .send(
          billPayload(fixtures, {
            plannedPaymentMethodId: METHOD.CREDIT_CARD,
            digitableLine: BANK_SLIP_LINE,
          }),
        )
        .expect(400);
      expect(refused.body.message).toBe(
        'linha digitável só se aplica quando a forma prevista é Boleto, não Cartão de crédito',
      );

      const byCard = await createBill({
        plannedPaymentMethodId: METHOD.CREDIT_CARD,
      });
      expect(byCard.digitableLine).toBeNull();

      const switched = await server()
        .patch(`/bills/${asBankSlip.id}`)
        .send({ plannedPaymentMethodId: METHOD.CASH })
        .expect(400);
      expect(switched.body.message).toContain('linha digitável');
      await server()
        .patch(`/bills/${asBankSlip.id}`)
        .send({ plannedPaymentMethodId: METHOD.CASH, digitableLine: null })
        .expect(200);
    });

    it('cadastra boleto já pago com forma e recusa forma sem data', async () => {
      const created = await createBill({
        paymentDate: '2026-07-08',
        paymentMethodId: METHOD.PIX,
        bankId: itau,
      });
      expect(created).toMatchObject({
        status: 'PAID',
        paymentMethodId: METHOD.PIX,
        bankId: itau,
      });

      const refused = await server()
        .post('/bills')
        .send(billPayload(fixtures, { paymentMethodId: METHOD.PIX }))
        .expect(400);
      expect(refused.body.message).toBe(
        'Data de pagamento é obrigatória quando a forma de pagamento é informada',
      );
    });
  });

  describe('totais e filtros', () => {
    it('total por forma bate com a soma da listagem, respeitando os filtros', async () => {
      const card = await createCard();
      const amounts = ['100.10', '200.20', '0.30', '999.99', '12.34'];
      const [a, b, c, d, e] = await Promise.all(
        amounts.map((amount) => createBill({ amount })),
      );
      await pay(a.id, { paymentMethodId: METHOD.PIX, bankId: itau }).expect(
        200,
      );
      await pay(b.id, { paymentMethodId: METHOD.PIX, bankId: itau }).expect(
        200,
      );
      await pay(c.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: card.id,
      }).expect(200);
      await context.prisma.bill.update({
        where: { id: d.id },
        data: { status: 'PAID', paymentDate: new Date('2026-07-01') },
      });
      void e;

      const cents = (value: string) => Math.round(Number(value) * 100);
      for (const query of [
        '',
        `?companyId=${fixtures.companyA}`,
        '?status=PAID',
        `?paymentMethodId=${METHOD.PIX}`,
        '?paymentMethodId=none',
        `?cardId=${card.id}`,
      ]) {
        const [list, totals] = await Promise.all([
          server().get(`/bills${query}`).expect(200),
          server().get(`/bills/payment-method-totals${query}`).expect(200),
        ]);
        const listSum = list.body.reduce(
          (acc: number, bill: { amount: string }) => acc + cents(bill.amount),
          0,
        );
        const groupSum = totals.body.groups.reduce(
          (acc: number, group: { total: string }) => acc + cents(group.total),
          0,
        );
        expect(cents(totals.body.total)).toBe(listSum);
        expect(groupSum).toBe(listSum);
        expect(totals.body.count).toBe(list.body.length);
      }

      const all = await server()
        .get('/bills/payment-method-totals')
        .expect(200);
      expect(all.body.groups).toEqual([
        {
          key: METHOD.PIX,
          label: 'PIX',
          type: 'PIX',
          total: '300.30',
          count: 2,
        },
        {
          key: METHOD.CREDIT_CARD,
          label: 'Cartão de crédito',
          type: 'CREDIT_CARD',
          total: '0.30',
          count: 1,
        },
        {
          key: 'none',
          label: 'Não informada',
          type: null,
          total: '999.99',
          count: 1,
        },
        {
          key: 'pending',
          label: 'Em aberto',
          type: null,
          total: '12.34',
          count: 1,
        },
      ]);

      const legacy = await server()
        .get('/bills?paymentMethodId=none')
        .expect(200);
      expect(legacy.body.map((bill: { id: string }) => bill.id)).toEqual([
        d.id,
      ]);
      expect(legacy.body[0].paymentMethod).toBeNull();
    });

    it('totais de NFs de serviço e faturas somam o líquido por forma', async () => {
      const receivable = (
        await server()
          .post('/receivables')
          .send(receivablePayload(fixtures))
          .expect(201)
      ).body;
      await server()
        .post(`/receivables/${receivable.id}/receipt`)
        .send({
          receiptDate: '2026-07-02',
          paymentMethodId: METHOD.TRANSFER,
          bankId: itau,
        })
        .expect(200);
      const receivableTotals = await server()
        .get('/receivables/payment-method-totals')
        .expect(200);
      expect(receivableTotals.body.total).toBe(money(receivable.netAmount));
      expect(receivableTotals.body.groups[0]).toMatchObject({
        key: METHOD.TRANSFER,
        total: money(receivable.netAmount),
      });

      await server()
        .post('/project-billings')
        .send({
          number: 'FAT-3',
          companyId: fixtures.companyA,
          projectId: fixtures.projectA,
          amount: '1000.00',
          retainageAmount: '100.00',
          dueDate: '2026-06-15',
          paymentDate: '2026-06-20',
          paymentMethodId: METHOD.PIX,
          bankId: itau,
        })
        .expect(201);
      const billingTotals = await server()
        .get(
          `/project-billings/payment-method-totals?paymentMethodId=${METHOD.PIX}`,
        )
        .expect(200);
      expect(billingTotals.body).toMatchObject({
        total: '900.00',
        count: 1,
        groups: [{ key: METHOD.PIX, total: '900.00', count: 1 }],
      });
    });
  });

  describe('relatórios', () => {
    it('gastos por cartão batem com os lançamentos', async () => {
      const corporate = await createCard();
      const fuel = await createCard({
        nickname: 'Combustível',
        lastFourDigits: '5555',
        brand: 'MASTERCARD',
      });
      const payments: [string, string, string][] = [
        [corporate.id, '150.00', '2026-07-03'],
        [corporate.id, '49.90', '2026-07-28'],
        [corporate.id, '300.00', '2026-08-02'],
        [fuel.id, '80.00', '2026-07-15'],
      ];
      for (const [cardId, amount, paymentDate] of payments) {
        const bill = await createBill({ amount });
        await server()
          .post(`/bills/${bill.id}/payment`)
          .send({
            paymentDate,
            paymentMethodId: METHOD.CREDIT_CARD,
            cardId,
          })
          .expect(200);
      }
      const pix = await createBill({ amount: '999.00' });
      await pay(pix.id, { paymentMethodId: METHOD.PIX, bankId: itau }).expect(
        200,
      );

      const report = await server()
        .get('/reports/card-spending?from=2026-07&to=2026-08')
        .expect(200);
      expect(report.body.total).toBe('579.90');
      expect(report.body.count).toBe(4);
      expect(
        report.body.cards.map(
          (row: { card: { nickname: string }; total: string }) => [
            row.card.nickname,
            row.total,
          ],
        ),
      ).toEqual([
        ['Combustível', '80.00'],
        ['Corporativo Itaú', '499.90'],
      ]);
      const corporateRow = report.body.cards[1];
      expect(corporateRow.months).toMatchObject([
        { month: '2026-07', total: '199.90', count: 2 },
        { month: '2026-08', total: '300.00', count: 1 },
      ]);
      expect(
        corporateRow.months[0].entries.map(
          (entry: { amount: string }) => entry.amount,
        ),
      ).toEqual(['150.00', '49.90']);

      const filtered = await server()
        .get(
          `/reports/card-spending?from=2026-07&to=2026-07&cardId=${corporate.id}`,
        )
        .expect(200);
      expect(filtered.body).toMatchObject({ total: '199.90', count: 2 });
    });

    it('fluxo de caixa agrupa entradas e saídas por forma só em caixa', async () => {
      const bill = await createBill({ amount: '250.00' });
      await pay(bill.id, { paymentMethodId: METHOD.PIX, bankId: itau }).expect(
        200,
      );
      const legacy = await createBill({ amount: '50.00' });
      await context.prisma.bill.update({
        where: { id: legacy.id },
        data: { status: 'PAID', paymentDate: new Date('2026-07-10') },
      });
      const receivable = (
        await server()
          .post('/receivables')
          .send(receivablePayload(fixtures))
          .expect(201)
      ).body;
      await server()
        .post(`/receivables/${receivable.id}/receipt`)
        .send({
          receiptDate: '2026-07-02',
          paymentMethodId: METHOD.PIX,
          bankId: itau,
        })
        .expect(200);

      const refused = await server()
        .get('/reports/cashflow?from=2026-07&to=2026-07&groupBy=paymentMethod')
        .expect(400);
      expect(refused.body.message).toBe(
        'Agrupamento por forma de pagamento só está disponível no regime de caixa',
      );

      const report = await server()
        .get(
          '/reports/cashflow?from=2026-07&to=2026-07&regime=cash&groupBy=paymentMethod',
        )
        .expect(200);
      expect(report.body.byPaymentMethod).toEqual([
        {
          key: METHOD.PIX,
          label: 'PIX',
          type: 'PIX',
          inflow: money(receivable.netAmount),
          outflow: '250.00',
          balance: (Number(receivable.netAmount) - 250).toFixed(2),
        },
        {
          key: 'none',
          label: 'Não informada',
          type: null,
          inflow: '0.00',
          outflow: '50.00',
          balance: '-50.00',
        },
      ]);

      const plain = await server()
        .get('/reports/cashflow?from=2026-07&to=2026-07&regime=cash')
        .expect(200);
      expect(plain.body.byPaymentMethod).toBeNull();
    });

    it('total por banco considera todas as formas que têm banco', async () => {
      const debit = await createCard({ lastFourDigits: '9876', type: 'DEBIT' });
      const credit = await createCard();
      const byDebit = await createBill({ amount: '120.00' });
      await pay(byDebit.id, {
        paymentMethodId: METHOD.DEBIT_CARD,
        cardId: debit.id,
        bankId: itau,
      }).expect(200);
      const byCredit = await createBill({ amount: '70.00' });
      await pay(byCredit.id, {
        paymentMethodId: METHOD.CREDIT_CARD,
        cardId: credit.id,
      }).expect(200);
      const receivable = (
        await server()
          .post('/receivables')
          .send(receivablePayload(fixtures))
          .expect(201)
      ).body;
      await server()
        .post(`/receivables/${receivable.id}/receipt`)
        .send({
          receiptDate: '2026-07-02',
          paymentMethodId: METHOD.TRANSFER,
          bankId: itau,
        })
        .expect(200);
      await server()
        .post('/project-billings')
        .send({
          number: 'FAT-4',
          companyId: fixtures.companyA,
          projectId: fixtures.projectA,
          amount: '1000.00',
          dueDate: '2026-07-15',
          paymentDate: '2026-07-20',
          paymentMethodId: METHOD.PIX,
          bankId: santander,
        })
        .expect(201);

      const report = await server()
        .get('/reports/bank-totals?from=2026-07&to=2026-07')
        .expect(200);
      const itauRow = report.body.banks.find(
        (row: { bankId: string }) => row.bankId === itau,
      );
      expect(itauRow).toMatchObject({
        receivables: money(receivable.netAmount),
        projectBillings: '0.00',
        outflow: '120.00',
      });
      const santanderRow = report.body.banks.find(
        (row: { bankId: string }) => row.bankId === santander,
      );
      expect(santanderRow).toMatchObject({
        projectBillings: '1000.00',
        inflow: '1000.00',
        outflow: '0.00',
      });
    });
  });

  describe('atribuição em lote de forma a lançamentos antigos', () => {
    it('ADMIN atribui forma a pagamentos sem forma; OPERATOR não pode', async () => {
      const [first, second, unpaid] = await Promise.all([
        createBill(),
        createBill(),
        createBill(),
      ]);
      await context.prisma.bill.updateMany({
        where: { id: { in: [first.id, second.id] } },
        data: { status: 'PAID', paymentDate: new Date('2026-07-01') },
      });
      const body = {
        entity: 'bill',
        ids: [first.id, second.id],
        paymentMethodId: METHOD.TRANSFER,
        bankId: itau,
      };

      await server().post('/payments/assign-method').send(body).expect(403);

      const withUnpaid = await admin
        .post('/payments/assign-method')
        .send({ ...body, ids: [first.id, unpaid.id] })
        .expect(409);
      expect(withUnpaid.body.message).toBe(
        'Só é possível atribuir forma a lançamentos já pagos ou recebidos',
      );

      const missingBank = await admin
        .post('/payments/assign-method')
        .send({ ...body, bankId: undefined })
        .expect(400);
      expect(missingBank.body.message).toBe(
        'Banco é obrigatório para Transferência (TED/DOC)',
      );

      const assigned = await admin
        .post('/payments/assign-method')
        .send(body)
        .expect(200);
      expect(assigned.body).toEqual({ updated: 2 });

      const again = await admin
        .post('/payments/assign-method')
        .send(body)
        .expect(409);
      expect(again.body.message).toBe(
        'Há lançamentos que já têm forma de pagamento; estorne-os para alterar',
      );

      const bill = await server().get(`/bills/${first.id}`).expect(200);
      expect(bill.body).toMatchObject({
        paymentMethodId: METHOD.TRANSFER,
        bankId: itau,
      });
      expect(bill.body.paymentDate).toContain('2026-07-01');
    });
  });
});
