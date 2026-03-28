import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';

describe('Promocodes API (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    dataSource = moduleFixture.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await dataSource.query(
      'TRUNCATE TABLE activations, promocodes RESTART IDENTITY CASCADE',
    );
  });

  const createPromo = (overrides: object = {}) =>
    request(app.getHttpServer())
      .post('/promocodes')
      .send({ code: 'TEST', discount: 20, limit: 2, ...overrides });

  describe('POST /promocodes', () => {
    it('201 — creates a promocode and returns it', async () => {
      const res = await createPromo({
        code: 'SAVE10',
        discount: 10,
        limit: 5,
      }).expect(201);

      expect(res.body).toMatchObject({
        code: 'SAVE10',
        discount: 10,
        limit: 5,
      });
      expect(res.body.id).toBeDefined();
      expect(res.body.createdAt).toBeDefined();
    });

    it('201 — creates a promocode with expiresAt', async () => {
      const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
      const res = await createPromo({ code: 'EXPIRES', expiresAt }).expect(201);

      expect(res.body.expiresAt).toBeDefined();
    });

    it('409 — duplicate code', async () => {
      await createPromo({ code: 'DUPE' });
      await createPromo({ code: 'DUPE' }).expect(409);
    });

    it('400 — missing required fields', async () => {
      await request(app.getHttpServer())
        .post('/promocodes')
        .send({})
        .expect(400);
    });

    it('400 — discount out of range (0 and 101)', async () => {
      await createPromo({ code: 'D1', discount: 0 }).expect(400);
      await createPromo({ code: 'D2', discount: 101 }).expect(400);
    });

    it('400 — limit less than 1', async () => {
      await createPromo({ code: 'L1', limit: 0 }).expect(400);
    });

    it('400 — expiresAt in the past', async () => {
      await createPromo({
        code: 'PAST',
        expiresAt: '2000-01-01T00:00:00Z',
      }).expect(400);
    });

    it('400 — unknown extra fields are rejected', async () => {
      await request(app.getHttpServer())
        .post('/promocodes')
        .send({ code: 'X', discount: 10, limit: 1, hack: true })
        .expect(400);
    });
  });

  describe('GET /promocodes', () => {
    it('200 — returns empty array when no promocodes exist', async () => {
      const res = await request(app.getHttpServer())
        .get('/promocodes')
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it('200 — returns all promocodes with activationsCount', async () => {
      await createPromo({ code: 'A', discount: 5, limit: 3 });
      await createPromo({ code: 'B', discount: 15, limit: 10 });

      const res = await request(app.getHttpServer())
        .get('/promocodes')
        .expect(200);

      expect(res.body).toHaveLength(2);
      expect(res.body[0]).toHaveProperty('activationsCount');
    });
  });

  describe('GET /promocodes/:id', () => {
    it('200 — returns a single promocode with activationsCount', async () => {
      const { body: created } = await createPromo({ code: 'SINGLE' });

      const res = await request(app.getHttpServer())
        .get(`/promocodes/${created.id}`)
        .expect(200);

      expect(res.body).toMatchObject({
        id: created.id,
        code: 'SINGLE',
        activationsCount: 0,
      });
    });

    it('404 — unknown id', async () => {
      await request(app.getHttpServer())
        .get('/promocodes/00000000-0000-0000-0000-000000000000')
        .expect(404);
    });

    it('400 — non-UUID id', async () => {
      await request(app.getHttpServer())
        .get('/promocodes/not-a-uuid')
        .expect(400);
    });
  });

  describe('POST /promocodes/:id/activate', () => {
    let promoId: string;

    beforeEach(async () => {
      const { body } = await createPromo({ code: 'ACT', limit: 2 });
      promoId = body.id;
    });

    it('201 — activates a promocode and returns the activation', async () => {
      const res = await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'user@example.com' })
        .expect(201);

      expect(res.body).toMatchObject({ email: 'user@example.com' });
      expect(res.body.id).toBeDefined();
      expect(res.body.activatedAt).toBeDefined();
    });

    it('409 — same email cannot activate the same promocode twice', async () => {
      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'user@example.com' });

      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'user@example.com' })
        .expect(409);
    });

    it('treats email as case-insensitive (User@Example.com == user@example.com)', async () => {
      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'User@Example.com' });

      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'user@example.com' })
        .expect(409);
    });

    it('409 — cannot activate beyond the limit', async () => {
      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'first@example.com' });

      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'second@example.com' });

      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'third@example.com' })
        .expect(409);
    });

    it('409 — expired promocode cannot be activated', async () => {
      const { body } = await createPromo({
        code: 'EXPIRING',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

      await dataSource.query(
        `UPDATE promocodes SET "expiresAt" = '2000-01-01' WHERE id = $1`,
        [body.id],
      );

      await request(app.getHttpServer())
        .post(`/promocodes/${body.id}/activate`)
        .send({ email: 'user@example.com' })
        .expect(409);
    });

    it('404 — unknown promocode id', async () => {
      await request(app.getHttpServer())
        .post('/promocodes/00000000-0000-0000-0000-000000000000/activate')
        .send({ email: 'user@example.com' })
        .expect(404);
    });

    it('400 — invalid email', async () => {
      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'not-an-email' })
        .expect(400);
    });

    it('400 — non-UUID promocode id', async () => {
      await request(app.getHttpServer())
        .post('/promocodes/bad-id/activate')
        .send({ email: 'user@example.com' })
        .expect(400);
    });

    it('activationsCount increments after activation', async () => {
      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'user@example.com' });

      const { body } = await request(app.getHttpServer()).get(
        `/promocodes/${promoId}`,
      );
      expect(body.activationsCount).toBe(1);
    });

    it('different emails can activate the same promocode independently', async () => {
      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'alice@example.com' })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/promocodes/${promoId}/activate`)
        .send({ email: 'bob@example.com' })
        .expect(201);
    });

    it('activationsCount is accurate after multiple activations', async () => {
      const { body } = await createPromo({ code: 'COUNT', limit: 10 });

      await Promise.all(
        ['a@x.com', 'b@x.com', 'c@x.com'].map((email) =>
          request(app.getHttpServer())
            .post(`/promocodes/${body.id}/activate`)
            .send({ email }),
        ),
      );

      const res = await request(app.getHttpServer()).get(
        `/promocodes/${body.id}`,
      );
      expect(res.body.activationsCount).toBe(3);
    });

    it('promocode with no expiresAt never expires', async () => {
      const { body } = await createPromo({ code: 'NOEXP', limit: 5 });
      expect(body.expiresAt).toBeNull();

      await request(app.getHttpServer())
        .post(`/promocodes/${body.id}/activate`)
        .send({ email: 'user@example.com' })
        .expect(201);
    });
  });

  // ------------------------------------------------------------------ concurrency

  describe('concurrency', () => {
    it('only limit=1 activation succeeds when N requests race for the same promocode', async () => {
      const { body } = await createPromo({ code: 'RACE1', limit: 1 });

      const results = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          request(app.getHttpServer())
            .post(`/promocodes/${body.id}/activate`)
            .send({ email: `racer${i}@example.com` }),
        ),
      );

      const successes = results.filter((r) => r.status === 201);
      const failures = results.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(9);
    });

    it('exactly limit activations succeed when N > limit requests race', async () => {
      const limit = 3;
      const { body } = await createPromo({ code: 'RACE2', limit });

      const results = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          request(app.getHttpServer())
            .post(`/promocodes/${body.id}/activate`)
            .send({ email: `racer${i}@example.com` }),
        ),
      );

      const successes = results.filter((r) => r.status === 201);
      const failures = results.filter((r) => r.status === 409);

      expect(successes).toHaveLength(limit);
      expect(failures).toHaveLength(10 - limit);
    });

    it('only one activation succeeds when N requests race with the same email', async () => {
      const { body } = await createPromo({ code: 'RACE3', limit: 100 });

      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          request(app.getHttpServer())
            .post(`/promocodes/${body.id}/activate`)
            .send({ email: 'same@example.com' }),
        ),
      );

      const successes = results.filter((r) => r.status === 201);
      const failures = results.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(9);
    });
  });
});
