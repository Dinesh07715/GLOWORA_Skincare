import pino from 'pino';
import { env, isTest } from '../config/env.js';
export const logger = pino({
  level: isTest ? (process.env.TEST_LOG ?? 'silent') : env.LOG_LEVEL,
  redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', '*.password', '*.token'],
});
