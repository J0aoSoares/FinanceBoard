import {
  TestContext,
  closeTestApp,
  createTestApp,
  resetDatabase,
} from './helpers/test-app';
import {
  BaseFixtures,
  createBaseFixtures,
  receivablePayload,
} from './helpers/fixtures';

describe('Tomador da NF de serviço ligado ao cadastro de clientes', () => {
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

  it('exige um cliente cadastrado como tomador, não um texto', async () => {
    const asTextPayload: Record<string, unknown> = {
      ...receivablePayload(fixtures),
      clientName: 'Tomador em texto',
    };
    delete asTextPayload.clientId;

    const asText = await server()
      .post('/receivables')
      .send(asTextPayload)
      .expect(400);
    expect(asText.body.message).toEqual(
      expect.arrayContaining([
        'property clientName should not exist',
        'Tomador é obrigatório',
      ]),
    );

    const unknown = await server()
      .post('/receivables')
      .send(receivablePayload(fixtures, { clientId: 'inexistente' }))
      .expect(400);
    expect(unknown.body.message).toBe('Tomador informado não existe');

    const created = await server()
      .post('/receivables')
      .send(receivablePayload(fixtures, { clientId: fixtures.clientB }))
      .expect(201);
    expect(created.body.client).toMatchObject({ name: 'Cliente Beta' });
    expect(created.body).not.toHaveProperty('clientName');
  });

  it('a rota de nomes de tomador saiu', async () => {
    await server().get('/receivables/client-names').expect(404);
  });

  it('não exclui cliente que é tomador de NF de serviço', async () => {
    const client = await server()
      .post('/clients')
      .send({ name: 'Só tomador' })
      .expect(201);
    await server()
      .post('/receivables')
      .send(receivablePayload(fixtures, { clientId: client.body.id }))
      .expect(201);

    const refused = await server()
      .delete(`/clients/${client.body.id}`)
      .expect(409);
    expect(refused.body.message).toBe(
      'Não é possível excluir este cliente: ele é tomador de 1 NF de serviço',
    );
  });

  it('o relatório de retenções mostra o tomador pelo cadastro e não tem mais o bloco de boletos antigos', async () => {
    await server()
      .post('/receivables')
      .send(
        receivablePayload(fixtures, {
          clientId: fixtures.clientB,
          withholdings: [{ type: 'ISS', amount: '100.00' }],
        }),
      )
      .expect(201);

    const report = await server()
      .get('/reports/withholdings?from=2026-06&to=2026-06')
      .expect(200);
    expect(report.body.invoices[0].clientName).toBe('Cliente Beta');
    expect(report.body).not.toHaveProperty('legacy');
  });
});
