import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('Auth enabled by default (e2e)', () => {
  let app: INestApplication<App>;
  const keys = ['AUTH_ENABLED', 'ADMIN_USERNAME', 'ADMIN_PASSWORD', 'JWT_SECRET', 'NODE_ENV'];
  let previous: Record<string, string | undefined>;

  beforeAll(async () => {
    previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    delete process.env.AUTH_ENABLED;
    delete process.env.JWT_SECRET;
    delete process.env.NODE_ENV;
    process.env.ADMIN_USERNAME = 'default-admin';
    process.env.ADMIN_PASSWORD = 'default-only-passphrase-215!';

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('requires a token when AUTH_ENABLED is not set', async () => {
    await request(app.getHttpServer()).get('/products').expect(401);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: 20, quantity: 2, minimumStock: 0 })
      .expect(401);
  });

  it('signs tokens with a generated secret when JWT_SECRET is missing', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/login')
      .send({ username: 'default-admin', password: 'default-only-passphrase-215!' })
      .expect(200);

    await agent.get('/products').expect(200);
    await agent
      .get('/auth/me')
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ authEnabled: true, user: { username: 'default-admin' } }));
  });
});
