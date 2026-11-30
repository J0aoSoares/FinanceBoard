import { LOW_LOGIN_LIMIT as LIMIT } from './helpers/low-login-limit';
import * as request from 'supertest';
import { TEST_PASSWORD, TEST_USERS } from './helpers/auth';
import { TestContext, closeTestApp, createTestApp } from './helpers/test-app';

const BLOCKED_MESSAGE =
  'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.';

describe('Limite de tentativas de login atrás do proxy (/auth/login)', () => {
  let context: TestContext;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  const loginFrom = (forwardedFor: string, email: string, password: string) =>
    request(context.app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', forwardedFor)
      .send({ email, password });

  it('bloqueia só o IP que estourou o limite, não a empresa inteira', async () => {
    for (let attempt = 0; attempt < LIMIT; attempt++) {
      await loginFrom(
        '203.0.113.10',
        TEST_USERS.VIEWER.email,
        'senha-errada-123',
      ).expect(401);
    }

    const blocked = await loginFrom(
      '203.0.113.10',
      TEST_USERS.OPERATOR.email,
      TEST_PASSWORD,
    ).expect(429);
    expect(blocked.body.message).toBe(BLOCKED_MESSAGE);

    await loginFrom(
      '203.0.113.20',
      TEST_USERS.OPERATOR.email,
      TEST_PASSWORD,
    ).expect(200);
  });

  it('confia em um único salto: prefixar um IP falso no cabeçalho não escapa do bloqueio', async () => {
    for (let attempt = 0; attempt < LIMIT; attempt++) {
      await loginFrom(
        '203.0.113.30',
        TEST_USERS.ADMIN.email,
        'senha-errada-123',
      ).expect(401);
    }

    await loginFrom(
      '198.51.100.7, 203.0.113.30',
      TEST_USERS.OPERATOR.email,
      TEST_PASSWORD,
    ).expect(429);
  });
});
