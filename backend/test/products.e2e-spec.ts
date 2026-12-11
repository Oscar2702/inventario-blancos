import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { DatabaseService } from './../src/database/database.service';

describe('Products API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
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

  beforeEach(async () => {
    await app.get(DatabaseService).query('TRUNCATE TABLE products RESTART IDENTITY');
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists products and creates a product with generated fields', async () => {
    await request(app.getHttpServer())
      .get('/products')
      .expect(200)
      .expect([]);

    const response = await request(app.getHttpServer())
      .post('/products')
      .send({
        name: ' Toalla de baño ',
        category: ' Toallas ',
        price: 180,
        quantity: 10,
        minimumStock: 2,
      })
      .expect(201);

    expect(response.body).toMatchObject({
      id: 1,
      name: 'Toalla de baño',
      category: 'Toallas',
      price: 180,
      quantity: 10,
      minimumStock: 2,
    });
    expect(response.body.createdAt).toEqual(expect.any(String));
  });

  it('reads one product and returns 404 for a missing product', async () => {
    const created = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Sábanas', category: 'Cama', price: 450, quantity: 4, minimumStock: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/products/${created.body.id}`)
      .expect(200)
      .expect((response) => expect(response.body.name).toBe('Sábanas'));

    await request(app.getHttpServer()).get('/products/999').expect(404);
  });

  it('updates only the submitted fields', async () => {
    const created = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Mantel', category: 'Mesa', price: 230, quantity: 8, minimumStock: 2 })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/products/${created.body.id}`)
      .send({ quantity: 5 })
      .expect(200)
      .expect((response) => {
        expect(response.body.quantity).toBe(5);
        expect(response.body.name).toBe('Mantel');
      });
  });

  it('rejects invalid values, empty updates and unknown properties', async () => {
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: '180', quantity: 3, minimumStock: 1 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: 180, quantity: -1, minimumStock: 1 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: 10_000_000_000, quantity: 3, minimumStock: 1 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: 180, quantity: 2_147_483_648, minimumStock: 1 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Toalla', category: 'Baño', price: 180, quantity: 3, minimumStock: 1, internalId: 7 })
      .expect(400);

    await request(app.getHttpServer()).patch('/products/1').send({}).expect(400);
  });

  it('rejects malformed product fields and accepts the supported numeric boundaries', async () => {
    const validProduct = {
      name: 'Toalla',
      category: 'Baño',
      price: 180,
      quantity: 3,
      minimumStock: 1,
    };
    const invalidProducts = [
      { ...validProduct, name: '   ' },
      { ...validProduct, name: 'x'.repeat(81) },
      { ...validProduct, category: '   ' },
      { ...validProduct, category: 'x'.repeat(81) },
      { ...validProduct, price: -0.01 },
      { ...validProduct, price: 10.001 },
      { ...validProduct, quantity: 1.5 },
      { ...validProduct, minimumStock: -1 },
      { ...validProduct, description: 'x'.repeat(151) },
      {},
    ];

    for (const product of invalidProducts) {
      await request(app.getHttpServer()).post('/products').send(product).expect(400);
    }

    await request(app.getHttpServer())
      .post('/products')
      .send({
        ...validProduct,
        price: 9_999_999_999.99,
        quantity: 2_147_483_647,
        minimumStock: 2_147_483_647,
      })
      .expect(201);

    await request(app.getHttpServer()).get('/products/not-an-integer').expect(400);
  });

  it('lets stock fall below the minimum, down to zero', async () => {
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Cortina', category: 'Cortinas', price: 300, quantity: 0, minimumStock: 3 })
      .expect(201)
      .expect((response) => {
        expect(response.body.quantity).toBe(0);
        expect(response.body.minimumStock).toBe(3);
      });

    const created = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Sábanas', category: 'Cama', price: 450, quantity: 4, minimumStock: 2 })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/products/${created.body.id}`)
      .send({ quantity: 1 })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/products/${created.body.id}`)
      .send({ minimumStock: 5 })
      .expect(200);

    await request(app.getHttpServer())
      .get(`/products/${created.body.id}`)
      .expect(200)
      .expect((response) => {
        expect(response.body.quantity).toBe(1);
        expect(response.body.minimumStock).toBe(5);
      });

    await request(app.getHttpServer())
      .patch('/products/999')
      .send({ quantity: 1 })
      .expect(404);
  });

  it('allows the database to store stock below the minimum', async () => {
    await expect(
      app.get(DatabaseService).query(
        `INSERT INTO products (name, category, price, quantity, minimum_stock)
         VALUES ($1, $2, $3, $4, $5)`,
        ['Toalla', 'Baño', 180, 0, 3],
      ),
    ).resolves.toBeDefined();
  });

  it('deletes a product and confirms it is gone', async () => {
    const created = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Cobertor', category: 'Cama', price: 520, quantity: 4, minimumStock: 2 })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/products/${created.body.id}`)
      .expect(200)
      .expect({ message: 'Producto eliminado correctamente' });

    await request(app.getHttpServer()).get('/products').expect(200).expect([]);
  });
});
