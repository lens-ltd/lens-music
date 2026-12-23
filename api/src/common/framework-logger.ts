import { LoggerService } from '@nestjs/common';
import logger from '../utils/logger';

/** They list every route and module at each start. */
const CHATTY = ['RouterExplorer', 'RoutesResolver', 'InstanceLoader'];

type Level = 'info' | 'warn' | 'error' | 'debug' | 'trace' | 'fatal';

/**
 * Sends what NestJS and every `new Logger('Name')` writes through our own log,
 * so those lines have the request id and the same format.
 */
export class FrameworkLogger implements LoggerService {
  log = this.writer('info');
  warn = this.writer('warn');
  error = this.writer('error');
  debug = this.writer('debug');
  verbose = this.writer('trace');
  fatal = this.writer('fatal');

  /** NestJS passes the message, then extras such as a stack, and the name of the logger last. */
  private writer(level: Level) {
    return (message: unknown, ...rest: unknown[]): void => {
      const module = typeof rest[rest.length - 1] === 'string' ? (rest.pop() as string) : undefined;
      const stack = rest.find((item): item is string => typeof item === 'string');
      const details = { ...(module && { module }), ...(stack && { stack }) };
      const at = level === 'info' && CHATTY.includes(module ?? '') ? 'debug' : level;
      if (typeof message === 'string') logger[at](details, message);
      else logger[at]({ ...details, ...(message instanceof Error ? { err: message } : { data: message }) });
    };
  }
}
