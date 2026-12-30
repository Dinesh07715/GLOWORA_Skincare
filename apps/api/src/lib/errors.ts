export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}
export const badRequest = (m: string, code = 'bad_request', d?: unknown) => new AppError(400, code, m, d);
export const unauthorized = (m = 'Please sign in to continue') => new AppError(401, 'unauthorized', m);
export const forbidden = (m = 'You do not have permission to do this') => new AppError(403, 'forbidden', m);
export const notFound = (what = 'Resource') => new AppError(404, 'not_found', `${what} not found`);
export const conflict = (m: string, code = 'conflict', d?: unknown) => new AppError(409, code, m, d);
