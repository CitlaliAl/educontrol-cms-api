import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ScheduleModel } from '../src/models/Schedule';
import { UserModel } from '../src/models/User';
import { articleService } from '../src/services/articleService';

let mongoServer: MongoMemoryServer;
const app = createApp();
let token = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const hash = await bcrypt.hash('TestPass123!', 10);
  await UserModel.create({
    user_id: 'usr_test_admin',
    email: 'admin@educontrol.edu',
    name: 'Citlali · Administradora',
    password_hash: hash,
    role: 'admin',
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('EduControl CMS API', () => {
  it('GET /api/v1/health responds 200 when MongoDB is connected', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('POST /api/v1/auth/login rejects bad password and succeeds for valid admin', async () => {
    const bad = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@educontrol.edu', password: 'wrong' });
    expect(bad.status).toBe(401);

    const ok = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@educontrol.edu', password: 'TestPass123!' });
    expect(ok.status).toBe(200);
    expect(ok.body.access_token).toBeTruthy();
    token = ok.body.access_token;
  });

  it('creates categories, tags, drafts, enforces idempotency and optimistic concurrency', async () => {
    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Innovación Escolar', description: 'Casos de aula' });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.category_id;

    const dupCat = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Innovación Escolar' });
    expect(dupCat.status).toBe(409);

    const tagRes = await request(app)
      .post('/api/v1/tags')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Bitácora' });
    expect(tagRes.status).toBe(201);

    const draftPayload = {
      title: 'Primer artículo de prueba',
      content: 'Contenido inicial en **Markdown**.',
      post_type: 'bitacora',
      category_ids: [categoryId],
      tag_ids: [tagRes.body.tag_id],
    };

    const create1 = await request(app)
      .post('/api/v1/articles')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'create-art-1')
      .send(draftPayload);
    expect(create1.status).toBe(201);
    expect(create1.body.status).toBe('draft');
    const articleId = create1.body.article_id;

    const replay = await request(app)
      .post('/api/v1/articles')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'create-art-1')
      .send(draftPayload);
    expect(replay.status).toBe(201);
    expect(replay.body.article_id).toBe(articleId);

    const conflictKey = await request(app)
      .post('/api/v1/articles')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'create-art-1')
      .send({ ...draftPayload, title: 'Otro título' });
    expect(conflictKey.status).toBe(409);

    const patchOk = await request(app)
      .patch(`/api/v1/articles/${articleId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Primer artículo editado', expected_version: 1 });
    expect(patchOk.status).toBe(200);
    expect(patchOk.body.version).toBe(2);

    const stalePatch = await request(app)
      .patch(`/api/v1/articles/${articleId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Stale', expected_version: 1 });
    expect(stalePatch.status).toBe(409);

    const revs = await request(app)
      .get(`/api/v1/articles/${articleId}/revisions`)
      .set('Authorization', `Bearer ${token}`);
    expect(revs.status).toBe(200);
    expect(revs.body.items.length).toBe(2);
    const v1RevId = revs.body.items.find((r: { version: number }) => r.version === 1).revision_id;

    const restored = await request(app)
      .post(`/api/v1/articles/${articleId}/revisions/${v1RevId}/restore`)
      .set('Authorization', `Bearer ${token}`)
      .send({ expected_version: 2 });
    expect(restored.status).toBe(201);
    expect(restored.body.version).toBe(3);
    expect(restored.body.article.title).toBe('Primer artículo de prueba');
  });

  it('handles private preview tokens, media upload, publish, public query, schedule and archive', async () => {
    const mediaMissingAlt = await request(app)
      .post('/api/v1/media')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: 'portada.png',
        contentType: 'image/png',
      });
    expect(mediaMissingAlt.status).toBe(422);

    const mediaOk = await request(app)
      .post('/api/v1/media')
      .set('Authorization', `Bearer ${token}`)
      .field('alt_text', 'Portada EduControl')
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: 'portada.png',
        contentType: 'image/png',
      });
    expect(mediaOk.status).toBe(201);

    const fileFetch = await request(app).get(`/api/v1/media/${mediaOk.body.media_id}/file`);
    expect(fileFetch.status).toBe(200);
    expect(fileFetch.headers['content-type']).toContain('image/png');

    const created = await request(app)
      .post('/api/v1/articles')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Artículo con vista previa',
        content: 'Cuerpo completo del artículo.',
        media_ids: [mediaOk.body.media_id],
        featured_image_url: mediaOk.body.url,
      });
    expect(created.status).toBe(201);
    const artId = created.body.article_id;

    // Draft should NOT appear in public endpoints
    const pubBefore = await request(app).get('/api/v1/public/articles/articulo-con-vista-previa');
    expect(pubBefore.status).toBe(404);

    const prev = await request(app)
      .post(`/api/v1/articles/${artId}/preview`)
      .set('Authorization', `Bearer ${token}`)
      .send({ expires_in: 3600 });
    expect(prev.status).toBe(201);

    const prevRead = await request(app).get(`/api/v1/previews/${prev.body.token}`);
    expect(prevRead.status).toBe(200);
    expect(prevRead.headers['x-robots-tag']).toContain('noindex');

    const revokeRes = await request(app)
      .delete(`/api/v1/articles/${artId}/preview/${prev.body.preview_id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(revokeRes.status).toBe(200);

    const prevAfterRevoke = await request(app).get(`/api/v1/previews/${prev.body.token}`);
    expect(prevAfterRevoke.status).toBe(404);

    // Schedule validation (rejects past date)
    const pastSched = await request(app)
      .post(`/api/v1/articles/${artId}/schedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ publish_at: '2020-01-01T10:00:00Z', expected_version: 1 });
    expect(pastSched.status).toBe(422);

    const futureDate = new Date(Date.now() + 60_000).toISOString();
    const schedOk = await request(app)
      .post(`/api/v1/articles/${artId}/schedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ publish_at: futureDate, expected_version: 1 });
    expect(schedOk.status).toBe(202);
    expect(schedOk.body.status).toBe('scheduled');

    // Simulate due schedule and run worker
    await ScheduleModel.updateOne(
      { schedule_id: schedOk.body.schedule_id },
      { $set: { publish_at: new Date(Date.now() - 1000) } }
    );
    const workerRes = await articleService.processDueSchedules();
    expect(workerRes.processed).toBe(1);

    const pubAfter = await request(app).get('/api/v1/public/articles/articulo-con-vista-previa');
    expect(pubAfter.status).toBe(200);
    expect(pubAfter.body.status).toBe('published');

    // Archive hides from public
    const delRes = await request(app)
      .delete(`/api/v1/articles/${artId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.status).toBe('archived');

    const pubAfterArchive = await request(app).get(
      '/api/v1/public/articles/articulo-con-vista-previa'
    );
    expect(pubAfterArchive.status).toBe(404);
  });
});
