import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

// 404 for unknown routes
export function notFound(req: Request, res: Response): void {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Central error handler. Express 5 forwards rejected promises from async
// handlers here automatically, so routes need no try/catch boilerplate.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  // Zod validation failure → 400 with readable issues
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }

  // Errors that carry their own client status (bad JSON body, 401 helper…)
  if (err instanceof Error && 'status' in err && typeof err.status === 'number' && err.status < 500) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // Unknown failure → 500, details only in server logs
  console.error('[error]', err);
  res.status(500).json({ error: 'Internal server error' });
}