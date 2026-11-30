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
} from './helpers/fixtures';

describe('Módulo de faturas antigo removido', () => {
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

  it('as rotas /invoices não existem mais', async () => {
    await server().get('/invoices').expect(404);
    await server()
      .post('/invoices')
      .send({ number: 'FAT-01', companyId: fixtures.companyA })
      .expect(404);
  });

  it('o boleto usa só as próprias datas e não expõe campos de fatura', async () => {
    const created = await server()
      .post('/bills')
      .send(billPayload(fixtures, { dueDate: '2026-07-10' }))
      .expect(201);

    expect(created.body).not.toHaveProperty('invoiceId');
    expect(created.body).not.toHaveProperty('invoice');
    expect(created.body).not.toHaveProperty('effectiveDueDate');

    const july = await server()
      .get('/bills?month=2026-07&dateBasis=due')
      .expect(200);
    expect(july.body.map((bill: { id: string }) => bill.id)).toEqual([
      created.body.id,
    ]);
  });
});
