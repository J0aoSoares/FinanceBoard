import { readFileSync } from 'fs';
import { join } from 'path';
import { UserRole } from '@prisma/client';
import { nameKey } from '../src/common/name-key.util';
import { AuthClient, TEST_USERS, authClient, loginAs } from './helpers/auth';
import { BaseFixtures, createBaseFixtures } from './helpers/fixtures';
import {
  TestContext,
  closeTestApp,
  createTestApp,
  resetDatabase,
} from './helpers/test-app';

const fixture = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', 'nfe', name));

describe('Importação de NF-e (/bills/import/nfe)', () => {
  let context: TestContext;
  let fixtures: BaseFixtures;
  let viewer: AuthClient;

  beforeAll(async () => {
    context = await createTestApp();
    viewer = authClient(
      context.app,
      (await loginAs(context.app, UserRole.VIEWER)).accessToken,
    );
  });

  beforeEach(async () => {
    await resetDatabase(context.prisma);
    fixtures = await createBaseFixtures(context.prisma);
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  const upload = (name: string, content: Buffer = fixture(name)) =>
    context.client.post('/bills/import/nfe').attach('file', content, name);

  const codes = (body: { warnings: { code: string }[] }) =>
    body.warnings.map((warning) => warning.code);

  const confirm = (
    proposal: {
      accessKey: string;
      number: string;
      issueDate: string;
      description: string;
      company: { id: string };
      supplier: { status: string; id?: string; name: string; document: string };
      installments: { label: string; dueDate: string | null; amount: string }[];
    },
    overrides: Record<string, unknown> = {},
  ) =>
    context.client.post('/bills/installments').send({
      accessKey: proposal.accessKey,
      documentNumber: proposal.number,
      issueDate: proposal.issueDate,
      description: proposal.description,
      companyId: proposal.company.id,
      categoryId: fixtures.category,
      ...(proposal.supplier.status === 'existing'
        ? { supplierId: proposal.supplier.id }
        : {
            newSupplier: {
              name: proposal.supplier.name,
              document: proposal.supplier.document,
            },
          }),
      installments: proposal.installments.map((item) => ({
        ...item,
        dueDate: item.dueDate ?? '2026-12-31',
      })),
      ...overrides,
    });

  it('lê uma nfeProc com várias duplicatas sem salvar nada', async () => {
    const response = await upload('nfeproc-multiple-duplicates.xml').expect(
      200,
    );

    expect(response.body).toMatchObject({
      number: '1201',
      series: '1',
      issueDate: '2026-11-20',
      authorized: true,
      totalAmount: '15000.00',
      description: 'Óleo diesel S10 (+1 item)',
      company: { id: fixtures.companyA, cnpj: '11111111000191' },
      supplier: {
        status: 'existing',
        id: fixtures.supplier,
        document: '33333333000153',
      },
      installments: [
        { label: '001', dueDate: '2026-12-20', amount: '5000.00' },
        { label: '002', dueDate: '2027-01-20', amount: '5000.00' },
        { label: '003', dueDate: '2027-02-20', amount: '5000.00' },
      ],
      warnings: [],
      possibleDuplicates: [],
    });
    expect(response.body.accessKey).toMatch(/^\d{44}$/);
    expect(await context.prisma.bill.count()).toBe(0);
    expect(await context.prisma.billGroup.count()).toBe(0);
  });

  it('nota sem cobrança vira um boleto com o total e sem vencimento; NFe puro é aceito com aviso', async () => {
    const response = await upload('nfe-pure-without-cobr.xml').expect(200);

    expect(response.body.authorized).toBe(false);
    expect(response.body.installments).toEqual([
      { label: '1', dueDate: null, amount: '980.40' },
    ]);
    expect(codes(response.body)).toEqual([
      'NOT_AUTHORIZED',
      'MISSING_DUE_DATE',
    ]);
  });

  it('avisa duplicata sem vencimento', async () => {
    const response = await upload('nfeproc-missing-due-date.xml').expect(200);
    expect(response.body.installments[0].dueDate).toBeNull();
    expect(codes(response.body)).toEqual(['MISSING_DUE_DATE']);
  });

  it('soma das duplicatas diferente do total é aviso, não erro', async () => {
    const response = await upload('nfeproc-amount-mismatch.xml').expect(200);
    expect(response.body.warnings).toEqual([
      {
        code: 'AMOUNT_MISMATCH',
        message:
          'A soma das duplicatas (R$ 10.000,00) difere do total da nota (R$ 10.300,00) em R$ 300,00',
      },
    ]);
  });

  it('recusa nota cancelada', async () => {
    const response = await upload('nfeproc-cancelled.xml').expect(422);
    expect(response.body.message).toBe(
      'Nota cancelada não pode ser importada (101: Cancelamento de NF-e homologado)',
    );
  });

  it('recusa nota de destinatário que não é empresa cadastrada', async () => {
    const response = await upload('nfeproc-unknown-recipient.xml').expect(422);
    expect(response.body.message).toBe(
      'Esta nota não foi emitida para nenhuma empresa cadastrada',
    );
  });

  it('recusa XML malformado, entidade externa, chave inválida e NFC-e', async () => {
    expect((await upload('malformed.xml').expect(400)).body.message).toBe(
      'XML inválido ou corrompido',
    );
    expect((await upload('external-entity.xml').expect(400)).body.message).toBe(
      'Arquivo XML com DTD ou entidades não é aceito',
    );
    expect(
      (await upload('nfeproc-invalid-access-key.xml').expect(400)).body.message,
    ).toBe('Chave de acesso da nota é inválida');
    expect((await upload('nfce-model-65.xml').expect(422)).body.message).toBe(
      'Só NF-e (modelo 55) pode ser importada; cupom fiscal (NFC-e) não é aceito',
    );
  });

  it('recusa arquivo que não é XML, sem arquivo e acima de 2 MB', async () => {
    const pdf = await upload('nota.pdf', Buffer.from('%PDF-1.4')).expect(400);
    expect(pdf.body.message).toBe(
      'Só arquivos XML da NF-e são aceitos nesta importação',
    );

    const missing = await context.client.post('/bills/import/nfe').expect(400);
    expect(missing.body.message).toBe('Envie o arquivo XML da NF-e');

    const big = await upload(
      'grande.xml',
      Buffer.alloc(2 * 1024 * 1024 + 1, ' '),
    ).expect(413);
    expect(big.body.message).toBe('Arquivo maior que 2 MB');
  });

  it('fornecedor novo é proposto e criado na confirmação, na mesma transação', async () => {
    const proposal = (await upload('nfeproc-new-supplier.xml').expect(200))
      .body;
    expect(proposal.supplier).toEqual({
      status: 'new',
      name: 'Britagem Serra Azul LTDA',
      tradeName: 'Serra Azul',
      document: '44556677000186',
    });
    expect(codes(proposal)).toEqual(['NEW_SUPPLIER']);
    expect(await context.prisma.supplier.count()).toBe(1);

    const created = await confirm(proposal).expect(201);
    expect(created.body).toHaveLength(2);
    const supplier = await context.prisma.supplier.findFirst({
      where: { document: '44556677000186' },
    });
    expect(supplier?.name).toBe('Britagem Serra Azul LTDA');
    expect(created.body[0].supplier.id).toBe(supplier?.id);

    const group = await context.prisma.billGroup.findFirst({
      include: { importedBy: true },
    });
    expect(group?.accessKey).toBe(proposal.accessKey);
    expect(group?.importedBy?.email).toBe(TEST_USERS.OPERATOR.email);
  });

  it('fornecedor cadastrado sem documento é achado pelo nome e recebe o CNPJ', async () => {
    await context.prisma.supplier.create({
      data: {
        name: 'Britagem Serra Azul LTDA',
        nameKey: nameKey('Britagem Serra Azul LTDA'),
      },
    });

    const proposal = (await upload('nfeproc-new-supplier.xml').expect(200))
      .body;
    expect(proposal.supplier.status).toBe('matchedByName');
    expect(codes(proposal)).toEqual(['SUPPLIER_DOCUMENT_LINKED']);

    await confirm(proposal).expect(201);
    const suppliers = await context.prisma.supplier.findMany({
      where: { nameKey: nameKey('Britagem Serra Azul LTDA') },
    });
    expect(suppliers).toHaveLength(1);
    expect(suppliers[0].document).toBe('44556677000186');
  });

  it('chave repetida é recusada dizendo quando e por quem, na leitura e na confirmação', async () => {
    const proposal = (
      await upload('nfeproc-multiple-duplicates.xml').expect(200)
    ).body;
    await confirm(proposal).expect(201);

    const date = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
    }).format(new Date());
    const expected = `Esta NF-e já foi importada em ${date} por ${TEST_USERS.OPERATOR.name}`;

    const again = await upload('nfeproc-multiple-duplicates.xml').expect(409);
    expect(again.body.message).toBe(expected);

    const twice = await confirm(proposal).expect(409);
    expect(twice.body.message).toBe(expected);
    expect(await context.prisma.billGroup.count()).toBe(1);
  });

  it('excluir os boletos libera a chave para importar de novo', async () => {
    const proposal = (
      await upload('nfeproc-multiple-duplicates.xml').expect(200)
    ).body;
    const created = await confirm(proposal).expect(201);
    await context.client
      .delete(`/bills/installments/${created.body[0].groupId}`)
      .expect(204);

    await upload('nfeproc-multiple-duplicates.xml').expect(200);
  });

  it('avisa boletos parecidos lançados à mão antes', async () => {
    await context.client
      .post('/bills')
      .send({
        documentNumber: 'NF 1201',
        description: 'Digitado à mão',
        amount: '15000.00',
        dueDate: '2026-12-20',
        companyId: fixtures.companyA,
        categoryId: fixtures.category,
        supplierId: fixtures.supplier,
      })
      .expect(201);

    const response = await upload('nfeproc-multiple-duplicates.xml').expect(
      200,
    );
    expect(codes(response.body)).toEqual(['POSSIBLE_DUPLICATE']);
    expect(response.body.possibleDuplicates).toHaveLength(1);
    expect(response.body.possibleDuplicates[0]).toMatchObject({
      documentNumber: 'NF 1201',
      totalAmount: '15000.00',
    });
  });

  it('confirmação recusa chave com dígito errado e fornecedor duplo', async () => {
    const proposal = (
      await upload('nfeproc-multiple-duplicates.xml').expect(200)
    ).body;
    const wrongKey =
      proposal.accessKey.slice(0, 43) +
      String((Number(proposal.accessKey[43]) + 1) % 10);

    const badKey = await confirm(proposal, { accessKey: wrongKey }).expect(400);
    expect(badKey.body.message).toBe('Chave de acesso da nota é inválida');

    const both = await confirm(proposal, {
      newSupplier: { name: 'Outro', document: '44556677000186' },
    }).expect(400);
    expect(both.body.message).toBe(
      'Informe o fornecedor cadastrado ou o novo fornecedor, não os dois',
    );
  });

  it('leitor não pode importar', async () => {
    await viewer
      .post('/bills/import/nfe')
      .attach('file', fixture('nfeproc-multiple-duplicates.xml'), 'nota.xml')
      .expect(403);
  });
});
