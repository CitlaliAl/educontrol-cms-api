import { NextFunction, Request, Response } from 'express';
import { IIdempotencyRecord, IdempotencyRecordModel } from '../models/IdempotencyRecord';
import { sha256Hex } from '../utils/crypto';
import { Errors } from '../utils/errors';

const TTL_MS = 24 * 60 * 60 * 1000;

export function withIdempotency(req: Request, res: Response, next: NextFunction) {
  const rawKey = req.headers['idempotency-key'];
  const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;

  if (!key || !key.trim()) {
    next();
    return;
  }

  const trimmedKey = key.trim();
  const scopeKey = `${req.method}:${req.baseUrl}${req.path}:${trimmedKey}`;
  const requestHash = sha256Hex({
    params: req.params,
    query: req.query,
    body: req.body ?? {},
  });

  IdempotencyRecordModel.findOne({
    scope_key: scopeKey,
    expires_at: { $gt: new Date() },
  })
    .lean<IIdempotencyRecord | null>()
    .then((existing) => {
      if (existing) {
        if (existing.request_hash !== requestHash) {
          next(Errors.conflict('Idempotency-Key ya utilizada con un cuerpo distinto'));
          return;
        }
        res.setHeader('Idempotency-Replayed', 'true');
        res.status(existing.status_code).json(existing.response_body);
        return;
      }

      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          IdempotencyRecordModel.create({
            scope_key: scopeKey,
            key: trimmedKey,
            method: req.method,
            path: `${req.baseUrl}${req.path}`,
            request_hash: requestHash,
            status_code: res.statusCode,
            response_body: body,
            expires_at: new Date(Date.now() + TTL_MS),
          }).catch(() => undefined);
        }
        return originalJson(body);
      }) as Response['json'];

      next();
    })
    .catch(next);
}
