import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import TestAgent from 'supertest/lib/agent';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

const ADMIN = { username: 'pentest-admin', password: 'test-only-passphrase-937!' };
const EMPLOYEE = { username: 'inventory-reader', password: 'employee-only-passphrase-482!' };
const CSRF = { 'X-Requested-With': 'inventario' };

describe('Auth and API security (e2e)', () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let previousEnvironment: Record<string, string | undefined>;
  const http = () => request(app.getHttpServer());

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
    process.env.ADMIN_USERNAME = ADMIN.username;
    process.env.ADMIN_PASSWORD = ADMIN.password;
    process.env.EMPLOYEE_USERNAME = EMPLOYEE.username;
    process.env.EMPLOYEE_PASSWORD = EMPLOYEE.password;
    delete process.env.NODE_ENV;

    moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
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

  /** Inicia sesión y devuelve un agente que conserva la cookie. */
  async function signIn(credentials: { username: string; password: string }): Promise<TestAgent> {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/login').set(CSRF).send(credentials).expect(200);
    return agent;
  }

  it('blocks product reads and writes without a session while keeping health public', async () => {
    await http().get('/products').expect(401);
    await http()
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: 20, quantity: 2, minimumStock: 0 })
      .expect(401);
    await http().get('/auth/me').expect(401);
    await http().get('/health').expect(200).expect({ status: 'ok', database: 'ok' });
  });

  it('rejects malformed, wrong-scheme, forged and expired tokens', async () => {
    await http().get('/products').set('Authorization', 'Bearer not-a-jwt').expect(401);
    await http().get('/products').set('Authorization', 'Basic dXNlcjpwYXNz').expect(401);
    await http().get('/products').set('Cookie', 'inventario_session=not-a-jwt').expect(401);

    const jwt = app.get(JwtService);
    const sst = Math.floor(Date.now() / 1000);
    const expired = await jwt.signAsync({ sub: 1, tv: 0, sst }, { expiresIn: '-1s' });
    await http().get('/products').set('Authorization', `Bearer ${expired}`).expect(401);

    const forged = await jwt.signAsync({ sub: 1, tv: 0, sst }, { secret: 'x'.repeat(40) });
    await http().get('/products').set('Authorization', `Bearer ${forged}`).expect(401);

    // Un token válido con versión de credenciales vieja tampoco sirve.
    const stale = await jwt.signAsync({ sub: 1, tv: 5, sst });
    await http().get('/products').set('Authorization', `Bearer ${stale}`).expect(401);

    // Los clientes de API pueden seguir usando Bearer.
    const valid = await jwt.signAsync({ sub: 1, username: ADMIN.username, role: 'admin', tv: 0, sst });
    await http().get('/products').set('Authorization', `Bearer ${valid}`).expect(200);
  });

  it('rejects invalid credentials without disclosing which value was wrong', async () => {
    const unknownUser = await http()
      .post('/auth/login')
      .send({ username: 'unknown-user', password: 'wrong-password' })
      .expect(401);
    const wrongPassword = await http()
      .post('/auth/login')
      .send({ username: ADMIN.username, password: 'wrong-password' })
      .expect(401);
    expect(unknownUser.body.message).toBe(wrongPassword.body.message);
  });

  it('validates login input types, empty values, and field lengths', async () => {
    const invalid = [
      { username: 123, password: 'password' },
      { username: 'admin', password: '' },
      { username: 'a'.repeat(81), password: 'password' },
      { username: 'admin', password: 'p'.repeat(201) },
      { username: 'admin', password: 'password', role: 'admin' },
    ];
    for (const body of invalid) {
      await http().post('/auth/login').send(body).expect(400);
    }
  });

  it('starts an HttpOnly session cookie and never returns the token or password data', async () => {
    const response = await http()
      .post('/auth/login')
      .send({ username: 'PENTEST-ADMIN', password: ADMIN.password })
      .expect(200);

    expect(response.body).toEqual({
      user: { id: expect.any(Number), username: ADMIN.username, role: 'admin' },
      expiresIn: 900,
    });
    const body = JSON.stringify(response.body);
    expect(body).not.toContain(ADMIN.password);
    expect(body).not.toContain('passwordHash');
    expect(body).not.toContain('token');

    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toMatch(/^inventario_session=/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');

    const agent = await signIn(ADMIN);
    await agent
      .get('/auth/me')
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ authEnabled: true, user: { role: 'admin' } }));
    await agent.get('/products').expect(200);
  });

  it('requires the CSRF header for changes made with the session cookie', async () => {
    const agent = await signIn(ADMIN);
    const product = { name: 'Toalla', category: 'Baño', price: 80, quantity: 4, minimumStock: 1 };

    await agent.post('/products').send(product).expect(403);
    await agent.post('/products').set('X-Requested-With', 'otro').send(product).expect(403);
    await agent.post('/products').set(CSRF).send(product).expect(201);
    // Las lecturas no la necesitan.
    await agent.get('/products').expect(200);
  });

  it('stores SQL-looking input as product text instead of executing it', async () => {
    const agent = await signIn(ADMIN);
    const name = "Toalla'); DROP TABLE products; --";
    const category = "Baño'); DELETE FROM users; --";

    const created = await agent
      .post('/products')
      .set(CSRF)
      .send({ name, category, price: 80, quantity: 4, minimumStock: 1 })
      .expect(201);
    expect(created.body).toMatchObject({ name, category });

    const list = await agent.get(`/products?search=${encodeURIComponent("'); DROP")}`).expect(200);
    expect(list.body.items).toHaveLength(1);
    await http().get('/health').expect(200);
  });

  it('lets employees view and register movements but not manage products, users or audit', async () => {
    const admin = await signIn(ADMIN);
    const employee = await signIn(EMPLOYEE);
    const created = await admin
      .post('/products')
      .set(CSRF)
      .send({ name: 'Juego de sábanas', category: 'Sábanas', price: 650, quantity: 5, minimumStock: 1 })
      .expect(201);
    const id = created.body.id as number;

    await employee.get('/products').expect(200).expect((r) => expect(r.body.total).toBe(1));
    await employee.get(`/products/${id}`).expect(200);
    await employee.get('/products/summary').expect(200);
    await employee.get(`/products/${id}/movements`).expect(200);

    await employee
      .post('/products')
      .set(CSRF)
      .send({ name: 'Toalla', category: 'Baño', price: 100, quantity: 2, minimumStock: 0 })
      .expect(403);
    await employee.patch(`/products/${id}`).set(CSRF).send({ quantity: 4 }).expect(403);
    await employee.delete(`/products/${id}`).set(CSRF).expect(403);
    await employee.post(`/products/${id}/restore`).set(CSRF).expect(403);
    await employee.get('/products?status=deleted').expect(403);
    await employee.get('/users').expect(403);
    await employee.get('/audit').expect(403);

    await employee
      .post(`/products/${id}/movements`)
      .set(CSRF)
      .send({ type: 'venta', quantity: 2 })
      .expect(201)
      .expect((r) => expect(r.body.movement.username).toBe(EMPLOYEE.username));

    const audit = await admin.get('/audit').expect(200);
    expect(audit.body.items[0]).toMatchObject({ action: 'stock.movement', username: EMPLOYEE.username });
  });

  it('limits repeated login attempts', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await http()
        .post('/auth/login')
        .send({ username: ADMIN.username, password: 'wrong-password' });
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it('counts login attempts on URL variants against the same limit', async () => {
    const paths = ['/auth/login', '/auth/login/', '/AUTH/LOGIN', '/Auth/Login/', '/auth/login', '/auth/login/'];
    const statuses: number[] = [];
    for (const path of paths) {
      const response = await http()
        .post(path)
        .send({ username: ADMIN.username, password: 'wrong-password' });
      statuses.push(response.status);
    }
    // Las variantes llegan a la ruta de login (401) y comparten el contador.
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it('refreshes the session and clears it on logout', async () => {
    const agent = await signIn(ADMIN);
    const refreshed = await agent.post('/auth/refresh').set(CSRF).expect(200);
    expect(String(refreshed.headers['set-cookie'])).toMatch(/^inventario_session=/);
    await agent.get('/products').expect(200);

    const logout = await agent.post('/auth/logout').set(CSRF).expect(200);
    expect(String(logout.headers['set-cookie'])).toMatch(/^inventario_session=;/);
    await agent.get('/products').expect(401);
  });

  it('changes the password and closes the other sessions', async () => {
    const current = await signIn(ADMIN);
    const other = await signIn(ADMIN);
    const newPassword = 'another-test-passphrase-551!';

    await current
      .post('/auth/password')
      .set(CSRF)
      .send({ currentPassword: 'wrong', newPassword })
      .expect(400);
    await current
      .post('/auth/password')
      .set(CSRF)
      .send({ currentPassword: ADMIN.password, newPassword: 'short' })
      .expect(400);
    await current
      .post('/auth/password')
      .set(CSRF)
      .send({ currentPassword: ADMIN.password, newPassword })
      .expect(200);

    await current.get('/products').expect(200);
    await other.get('/products').expect(401);
    await http().post('/auth/login').send(ADMIN).expect(401);
    await http().post('/auth/login').send({ ...ADMIN, password: newPassword }).expect(200);
  });

  it('lets admins manage users, and deactivation takes effect immediately', async () => {
    const admin = await signIn(ADMIN);
    const users = await admin.get('/users').expect(200);
    expect(users.body.map((u: { username: string }) => u.username).sort()).toEqual([
      EMPLOYEE.username,
      ADMIN.username,
    ]);
    expect(JSON.stringify(users.body)).not.toContain('password');

    const newUser = { username: ' Cajera.1 ', password: 'cashier-test-passphrase-11', role: 'employee' };
    await admin.post('/users').set(CSRF).send({ ...newUser, password: 'short' }).expect(400);
    await admin.post('/users').set(CSRF).send({ ...newUser, username: 'con espacio' }).expect(400);
    await admin.post('/users').set(CSRF).send({ ...newUser, role: 'root' }).expect(400);
    const created = await admin.post('/users').set(CSRF).send(newUser).expect(201);
    expect(created.body).toMatchObject({ username: 'cajera.1', role: 'employee', active: true });
    await admin.post('/users').set(CSRF).send(newUser).expect(409);

    const cashier = await signIn({ username: 'cajera.1', password: newUser.password });
    await cashier.get('/products').expect(200);

    await admin
      .patch(`/users/${created.body.id}`)
      .set(CSRF)
      .send({ active: false })
      .expect(200)
      .expect((r) => expect(r.body.active).toBe(false));
    await cashier.get('/products').expect(401);
    await http()
      .post('/auth/login')
      .send({ username: 'cajera.1', password: newUser.password })
      .expect(401);

    // Un administrador no puede bloquearse a sí mismo.
    const me = await admin.get('/auth/me').expect(200);
    await admin.patch(`/users/${me.body.user.id}`).set(CSRF).send({ active: false }).expect(400);
    await admin.patch(`/users/${me.body.user.id}`).set(CSRF).send({ role: 'employee' }).expect(400);
    await admin.patch('/users/999').set(CSRF).send({ active: true }).expect(404);
    await admin.patch(`/users/${created.body.id}`).set(CSRF).send({}).expect(400);

    const audit = await admin.get('/audit').expect(200);
    expect(audit.body.items.map((e: { action: string }) => e.action).slice(0, 2)).toEqual([
      'user.update',
      'user.create',
    ]);
  });
});
