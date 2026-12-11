import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { DatabaseService } from './../src/database/database.service';

// El login está desactivado en este archivo (ver setup-e2e.ts): las
// solicitudes actúan como el usuario de desarrollo con rol admin.
describe('Products API (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const base = { name: 'Toalla', category: 'Baño', price: 180, quantity: 3, minimumStock: 1 };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  beforeEach(async () => {
    await app
      .get(DatabaseService)
      .query('TRUNCATE TABLE products, stock_movements, audit_log RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await app.close();
  });

  async function create(product: Record<string, unknown>) {
    const response = await http().post('/products').send(product).expect(201);
    return response.body as { id: number } & Record<string, unknown>;
  }

  it('lists products as a page and creates a product with generated fields', async () => {
    await http()
      .get('/products')
      .expect(200)
      .expect({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 1 });

    const response = await http()
      .post('/products')
      .send({
        name: ' Toalla de baño ',
        category: ' Toallas ',
        price: 180,
        costPrice: 95.5,
        quantity: 10,
        minimumStock: 2,
        sku: ' TOA-001 ',
        size: 'Grande',
        color: 'Blanco',
      })
      .expect(201);

    expect(response.body).toMatchObject({
      id: 1,
      name: 'Toalla de baño',
      category: 'Toallas',
      sku: 'TOA-001',
      size: 'Grande',
      color: 'Blanco',
      price: 180,
      costPrice: 95.5,
      quantity: 10,
      minimumStock: 2,
      description: null,
      stockStatus: 'ok',
      deletedAt: null,
    });
    expect(response.body.createdAt).toEqual(expect.any(String));
    expect(response.body.updatedAt).toEqual(expect.any(String));

    const movements = await http().get('/products/1/movements').expect(200);
    expect(movements.body).toHaveLength(1);
    expect(movements.body[0]).toMatchObject({
      type: 'entrada',
      quantityChange: 10,
      quantityAfter: 10,
      note: 'Inventario inicial',
      username: 'desarrollo',
    });
  });

  it('reads one product and rejects missing, invalid and oversized ids', async () => {
    const created = await create({ ...base, name: 'Sábanas' });
    await http()
      .get(`/products/${created.id}`)
      .expect(200)
      .expect((response) => expect(response.body.name).toBe('Sábanas'));

    await http().get('/products/999').expect(404);
    await http().get('/products/not-an-integer').expect(400);
    await http().get('/products/0').expect(400);
    await http().get('/products/-1').expect(400);
    await http().get('/products/99999999999').expect(400);
    await http().patch('/products/99999999999').send({ price: 1 }).expect(400);
  });

  it('updates only the submitted fields and records quantity changes as adjustments', async () => {
    const created = await create({ ...base, name: 'Mantel', quantity: 8 });

    await http()
      .patch(`/products/${created.id}`)
      .send({ quantity: 5, color: 'Beige' })
      .expect(200)
      .expect((response) => {
        expect(response.body.quantity).toBe(5);
        expect(response.body.color).toBe('Beige');
        expect(response.body.name).toBe('Mantel');
      });

    // Texto vacío borra un campo opcional.
    await http()
      .patch(`/products/${created.id}`)
      .send({ color: '' })
      .expect(200)
      .expect((response) => expect(response.body.color).toBeNull());

    const movements = await http().get(`/products/${created.id}/movements`).expect(200);
    expect(movements.body[0]).toMatchObject({ type: 'ajuste', quantityChange: -3, quantityAfter: 5 });
  });

  it('rejects invalid values, empty updates and unknown properties', async () => {
    const invalidProducts = [
      { ...base, price: '180' },
      { ...base, quantity: -1 },
      { ...base, price: 10_000_000_000 },
      { ...base, quantity: 2_147_483_648 },
      { ...base, internalId: 7 },
      { ...base, name: '   ' },
      { ...base, name: 'x'.repeat(81) },
      { ...base, category: '   ' },
      { ...base, category: 'x'.repeat(81) },
      { ...base, price: -0.01 },
      { ...base, price: 10.001 },
      { ...base, quantity: 1.5 },
      { ...base, minimumStock: -1 },
      { ...base, description: 'x'.repeat(151) },
      { ...base, sku: 'con espacios' },
      { ...base, sku: 'x'.repeat(41) },
      { ...base, size: 'x'.repeat(41) },
      { ...base, costPrice: -1 },
      {},
    ];
    for (const product of invalidProducts) {
      await http().post('/products').send(product).expect(400);
    }

    await create({ ...base, price: 9_999_999_999.99, quantity: 2_147_483_647, minimumStock: 2_147_483_647 });
    await http().patch('/products/1').send({}).expect(400);
  });

  it('lets stock fall below the minimum, down to zero, and reports the status', async () => {
    await http()
      .post('/products')
      .send({ ...base, name: 'Cortina', quantity: 0, minimumStock: 3 })
      .expect(201)
      .expect((response) => expect(response.body.stockStatus).toBe('out'));

    const created = await create({ ...base, name: 'Sábanas', quantity: 4, minimumStock: 2 });
    await http()
      .patch(`/products/${created.id}`)
      .send({ quantity: 1, minimumStock: 5 })
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ quantity: 1, minimumStock: 5, stockStatus: 'low' });
      });

    await http().patch('/products/999').send({ quantity: 1 }).expect(404);

    await expect(
      app.get(DatabaseService).query(
        `INSERT INTO products (name, category, price, quantity, minimum_stock)
         VALUES ($1, $2, $3, $4, $5)`,
        ['Directo', 'Baño', 180, 0, 3],
      ),
    ).resolves.toBeDefined();
  });

  it('rejects duplicate products and SKUs but allows other sizes or colors', async () => {
    await create({ ...base, name: 'Juego de sábanas', size: 'Matrimonial', sku: 'SAB-01' });

    await http()
      .post('/products')
      .send({ ...base, name: 'JUEGO DE SÁBANAS', size: 'matrimonial' })
      .expect(409);
    await http()
      .post('/products')
      .send({ ...base, name: 'Otro', sku: 'sab-01' })
      .expect(409);
    const king = await create({ ...base, name: 'Juego de sábanas', size: 'King' });

    await http()
      .patch(`/products/${king.id}`)
      .send({ size: 'Matrimonial' })
      .expect(409);
  });

  it('sends deleted products to the trash and restores them', async () => {
    const created = await create({ ...base, name: 'Cobertor' });

    await http()
      .delete(`/products/${created.id}`)
      .expect(200)
      .expect({ message: 'Producto enviado a la papelera' });

    await http().get('/products').expect(200).expect((r) => expect(r.body.total).toBe(0));
    await http().get(`/products/${created.id}`).expect(404);
    await http().delete(`/products/${created.id}`).expect(404);

    const trash = await http().get('/products?status=deleted').expect(200);
    expect(trash.body.items).toHaveLength(1);
    expect(trash.body.items[0].deletedAt).toEqual(expect.any(String));

    // Un producto nuevo con el mismo nombre ocupa su lugar: restaurar choca.
    const replacement = await create({ ...base, name: 'Cobertor' });
    await http().post(`/products/${created.id}/restore`).expect(409);
    await http().delete(`/products/${replacement.id}`).expect(200);

    await http()
      .post(`/products/${created.id}/restore`)
      .expect(200)
      .expect((r) => expect(r.body.deletedAt).toBeNull());
    await http().post(`/products/${created.id}/restore`).expect(404);
  });

  it('registers sales, entries and adjustments with validation', async () => {
    const created = await create({ ...base, name: 'Almohada', quantity: 5 });
    const move = (body: Record<string, unknown>) =>
      http().post(`/products/${created.id}/movements`).send(body);

    await move({ type: 'venta', quantity: 2, note: 'Venta mostrador' })
      .expect(201)
      .expect((r) => {
        expect(r.body.product.quantity).toBe(3);
        expect(r.body.movement).toMatchObject({ type: 'venta', quantityChange: -2, quantityAfter: 3 });
      });
    await move({ type: 'venta', quantity: 4 }).expect(409);
    await move({ type: 'venta', quantity: 0 }).expect(400);
    await move({ type: 'entrada', quantity: 10 })
      .expect(201)
      .expect((r) => expect(r.body.product.quantity).toBe(13));
    await move({ type: 'ajuste', quantity: 13 }).expect(400);
    await move({ type: 'ajuste', quantity: 0 })
      .expect(201)
      .expect((r) => expect(r.body.product.stockStatus).toBe('out'));
    await move({ type: 'regalo', quantity: 1 }).expect(400);
    await move({ type: 'entrada', quantity: 1, extra: true }).expect(400);

    const history = await http().get(`/products/${created.id}/movements`).expect(200);
    expect(history.body.map((m: { type: string }) => m.type)).toEqual([
      'ajuste',
      'entrada',
      'venta',
      'entrada',
    ]);

    await http().delete(`/products/${created.id}`).expect(200);
    await move({ type: 'entrada', quantity: 1 }).expect(404);
  });

  it('paginates, searches, filters and sorts on the server', async () => {
    for (let index = 1; index <= 25; index += 1) {
      await create({
        ...base,
        name: `Producto ${String(index).padStart(2, '0')}`,
        category: index % 2 === 0 ? 'Cama' : 'Baño',
        price: index,
        quantity: index <= 3 ? 0 : index,
        minimumStock: 5,
      });
    }
    await create({ ...base, name: 'Funda 100% algodón', description: 'Tela suave', sku: 'FUN-9' });

    const firstPage = await http().get('/products?pageSize=10&sort=name&order=asc').expect(200);
    expect(firstPage.body).toMatchObject({ total: 26, page: 1, pageSize: 10, totalPages: 3 });
    expect(firstPage.body.items[0].name).toBe('Funda 100% algodón');

    const lastPage = await http().get('/products?pageSize=10&page=99').expect(200);
    expect(lastPage.body.page).toBe(3);
    expect(lastPage.body.items).toHaveLength(6);

    const byPrice = await http().get('/products?sort=price&order=desc&pageSize=1').expect(200);
    expect(byPrice.body.items[0].price).toBe(180);

    await http().get('/products?search=suave').expect(200).expect((r) => expect(r.body.total).toBe(1));
    await http().get('/products?search=fun-9').expect(200).expect((r) => expect(r.body.total).toBe(1));
    // Los comodines de SQL se buscan como texto literal.
    await http().get('/products?search=%25').expect(200).expect((r) => expect(r.body.total).toBe(1));
    await http().get('/products?search=_').expect(200).expect((r) => expect(r.body.total).toBe(0));

    await http().get('/products?category=Cama').expect(200).expect((r) => expect(r.body.total).toBe(12));
    await http().get('/products?status=out').expect(200).expect((r) => expect(r.body.total).toBe(3));
    await http().get('/products?status=low').expect(200).expect((r) => expect(r.body.total).toBe(5));

    for (const query of ['pageSize=0', 'pageSize=101', 'page=0', 'sort=password', 'order=up', 'status=x']) {
      await http().get(`/products?${query}`).expect(400);
    }
  });

  it('summarizes the inventory and lists categories', async () => {
    await create({ ...base, name: 'A', category: 'Cama', price: 100, costPrice: 60, quantity: 2, minimumStock: 1 });
    await create({ ...base, name: 'B', category: 'Baño', price: 50, quantity: 0, minimumStock: 1 });
    const deleted = await create({ ...base, name: 'C', category: 'Cortinas' });
    await http().delete(`/products/${deleted.id}`).expect(200);

    await http()
      .get('/products/summary')
      .expect(200)
      .expect({
        productCount: 2,
        unitCount: 2,
        lowStockCount: 1,
        outOfStockCount: 1,
        inventoryValue: 200,
        costValue: 120,
        productsWithCost: 1,
        deletedCount: 1,
        categories: ['Baño', 'Cama'],
      });
  });

  it('keeps an audit log of changes', async () => {
    const created = await create({ ...base, name: 'Edredón' });
    await http().patch(`/products/${created.id}`).send({ price: 999 }).expect(200);
    await http().delete(`/products/${created.id}`).expect(200);

    const audit = await http().get('/audit?pageSize=10').expect(200);
    expect(audit.body.items.map((entry: { action: string }) => entry.action)).toEqual([
      'product.delete',
      'product.update',
      'product.create',
    ]);
    expect(audit.body.items[1]).toMatchObject({
      username: 'desarrollo',
      entity: 'product',
      entityId: created.id,
      details: { name: 'Edredón', changes: { price: { from: 180, to: 999 } } },
    });
  });
});
