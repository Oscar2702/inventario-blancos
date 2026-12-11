import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('Auth and API security (e2e)', () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let previousEnvironment: Record<string, string | undefined>;

  beforeEach(async () => {
    previousEnvironment = {
      AUTH_ENABLED: process.env.AUTH_ENABLED,
      ADMIN_USERNAME: process.env.ADMIN_USERNAME,
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
      EMPLOYEE_USERNAME: process.env.EMPLOYEE_USERNAME,
      EMPLOYEE_PASSWORD: process.env.EMPLOYEE_PASSWORD,
      NODE_ENV: process.env.NODE_ENV,
    };
    process.env.AUTH_ENABLED = 'true';
    process.env.ADMIN_USERNAME = 'pentest-admin';
    process.env.ADMIN_PASSWORD = 'test-only-passphrase-937!';
    process.env.EMPLOYEE_USERNAME = 'inventory-reader';
    process.env.EMPLOYEE_PASSWORD = 'employee-only-passphrase-482!';
    delete process.env.NODE_ENV;

    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  async function login(): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'PENTEST-ADMIN', password: 'test-only-passphrase-937!' })
      .expect(200);
    return response.body.accessToken as string;
  }

  async function loginEmployee(): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'inventory-reader', password: 'employee-only-passphrase-482!' })
      .expect(200);
    expect(response.body.user.role).toBe('employee');
    return response.body.accessToken as string;
  }

  it('blocks product reads and writes without a bearer token while keeping health public', async () => {
    await request(app.getHttpServer()).get('/products').expect(401);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: 20, quantity: 2, minimumStock: 0 })
      .expect(401);
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', database: 'ok' });
  });

  it('rejects malformed, wrong-scheme, and expired tokens', async () => {
    await request(app.getHttpServer())
      .get('/products')
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401);

    await request(app.getHttpServer())
      .get('/products')
      .set('Authorization', 'Basic dXNlcjpwYXNz')
      .expect(401);

    const expiredToken = await app
      .get(JwtService)
      .signAsync({ sub: 1 }, { expiresIn: '-1s' });
    await request(app.getHttpServer())
      .get('/products')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);
  });

  it('rejects invalid credentials without disclosing which value was wrong', async () => {
    const unknownUser = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'unknown-user', password: 'wrong-password' })
      .expect(401);
    const wrongPassword = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'pentest-admin', password: 'wrong-password' })
      .expect(401);

    expect(unknownUser.body.message).toBe(wrongPassword.body.message);
  });

  it('validates login input types, empty values, and field lengths', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 123, password: 'password' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: '' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'a'.repeat(81), password: 'password' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: 'p'.repeat(201) })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: 'password', role: 'admin' })
      .expect(400);
  });

  it('returns a short-lived token without password data and accepts it for products', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'pentest-admin', password: 'test-only-passphrase-937!' })
      .expect(200);

    expect(response.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.user).toEqual({
      id: expect.any(Number),
      username: 'pentest-admin',
      role: 'admin',
    });
    expect(JSON.stringify(response.body)).not.toContain('test-only-passphrase-937!');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');

    await request(app.getHttpServer())
      .get('/products')
      .set('Authorization', `Bearer ${response.body.accessToken}`)
      .expect(200)
      .expect([]);
  });

  it('stores SQL-looking input as product text instead of executing it', async () => {
    const token = await login();
    const name = "Toalla'); DROP TABLE products; --";
    const category = "Baño'); DELETE FROM users; --";

    const created = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name, category, price: 80, quantity: 4, minimumStock: 1 })
      .expect(201);

    expect(created.body.name).toBe(name);
    expect(created.body.category).toBe(category);

    const list = await request(app.getHttpServer())
      .get('/products')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ name, category });
    await request(app.getHttpServer()).get('/health').expect(200);
  });

  it('allows employees to view products but forbids every product mutation', async () => {
    const adminToken = await login();
    const employeeToken = await loginEmployee();
    const created = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Juego de sábanas', category: 'Sábanas', price: 650, quantity: 5, minimumStock: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .get('/products')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(200)
      .expect((response) => expect(response.body).toHaveLength(1));
    await request(app.getHttpServer())
      .get(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ name: 'Toalla', category: 'Baño', price: 100, quantity: 2, minimumStock: 0 })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ quantity: 4 })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/products')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(200)
      .expect((response) => expect(response.body).toHaveLength(1));

    await request(app.getHttpServer())
      .patch(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ quantity: 4 })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('limits repeated login attempts', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'pentest-admin', password: 'wrong-password' });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it('counts login attempts on URL variants against the same limit', async () => {
    const paths = [
      '/auth/login',
      '/auth/login/',
      '/AUTH/LOGIN',
      '/Auth/Login/',
      '/auth/login',
      '/auth/login/',
    ];
    const statuses: number[] = [];
    for (const path of paths) {
      const response = await request(app.getHttpServer())
        .post(path)
        .send({ username: 'pentest-admin', password: 'wrong-password' });
      statuses.push(response.status);
    }

    // Las variantes llegan a la ruta de login (401) y comparten el contador.
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });
});
