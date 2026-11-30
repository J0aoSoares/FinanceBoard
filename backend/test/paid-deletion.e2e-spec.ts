import {
  TestContext,
  closeTestApp,
  createTestApp,
  resetDatabase,
} from './helpers/test-app';
import {
  BaseFixtures,
  billPayload,
  createBaseFixtures,
  installmentsPayload,
  receivablePayload,
  CASH,
} from './helpers/fixtures';

describe('Exclusão de lançamento pago', () => {
  let context: TestContext;
  let fixtures: BaseFixtures;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(context.prisma);
    fixtures = await createBaseFixtures(context.prisma);
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  const server = () => context.client;

  it('recusa excluir boleto pago e exclui depois do estorno', async () => {
    const bill = await server()
      .post('/bills')
      .send(billPayload(fixtures, { paymentDate: '2026-07-08', ...CASH }))
      .expect(201);

    const refused = await server().delete(`/bills/${bill.body.id}`).expect(409);
    expect(refused.body.message).toBe(
      'Não é possível excluir um boleto pago; estorne o pagamento antes',
    );
    expect(await context.prisma.bill.count()).toBe(1);

    await server().delete(`/bills/${bill.body.id}/payment`).expect(200);
    await server().delete(`/bills/${bill.body.id}`).expect(204);
    expect(await context.prisma.bill.count()).toBe(0);
  });

  it('recusa excluir um boleto pago de uma NF parcelada', async () => {
    const created = await server()
      .post('/bills/installments')
      .send(installmentsPayload(fixtures))
      .expect(201);
    await server()
      .post(`/bills/${created.body[1].id}/payment`)
      .send({ paymentDate: '2026-07-09', ...CASH })
      .expect(200);

    await server().delete(`/bills/${created.body[1].id}`).expect(409);
    await server().delete(`/bills/${created.body[0].id}`).expect(204);
    expect(await context.prisma.bill.count()).toBe(2);
  });

  it('recusa excluir NF de serviço recebida e exclui depois do estorno', async () => {
    const receivable = await server()
      .post('/receivables')
      .send(receivablePayload(fixtures))
      .expect(201);
    await server()
      .post(`/receivables/${receivable.body.id}/receipt`)
      .send({ receiptDate: '2026-07-05', ...CASH })
      .expect(200);

    const refused = await server()
      .delete(`/receivables/${receivable.body.id}`)
      .expect(409);
    expect(refused.body.message).toBe(
      'Não é possível excluir uma NF de serviço recebida; estorne o recebimento antes',
    );

    await server()
      .delete(`/receivables/${receivable.body.id}/receipt`)
      .expect(200);
    await server().delete(`/receivables/${receivable.body.id}`).expect(204);
    expect(await context.prisma.receivable.count()).toBe(0);
  });
});
