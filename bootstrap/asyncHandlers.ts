import { createRequire } from 'node:module';

/**
 * Express 4 ignores the promise an async handler returns, so a failed query would leave the request
 * hanging. This sends the rejection to the error middleware, which is what Express 5 does by default.
 */
const Layer = createRequire(import.meta.url)('express/lib/router/layer.js');

Layer.prototype.handle_request = function handleRequest(req: any, res: any, next: (err?: unknown) => void) {
  const handler = this.handle;
  if (handler.length > 3) return next(); // An error handler, not a request handler.
  try {
    const result = handler(req, res, next);
    if (typeof result?.catch === 'function') result.catch((err: unknown) => next(err ?? new Error('Request failed.')));
  } catch (err) {
    next(err);
  }
};
