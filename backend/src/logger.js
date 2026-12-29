import { pino } from 'pino';

export const createLogger = (config) =>
  pino({
    level: config.LOG_LEVEL,
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
  });

/** Device keys and verify tokens travel in query strings; keep them out of logs. */
export const redactUrl = (url) =>
  url.replace(/([?&](?:key|hub\.verify_token|access_token)=)[^&]*/gi, '$1[redacted]');
