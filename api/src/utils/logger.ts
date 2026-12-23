import pino, { LoggerOptions } from 'pino';
import { currentContext } from '../common/request-context';

// The readable format needs a development package, which a server does not install.
const isDev = ['development', 'test'].includes(process.env.NODE_ENV ?? '');

const SECRET_FIELDS = [
  'authorization', 'cookie', '["set-cookie"]', 'password', 'currentPassword', 'newPassword',
  'token', 'accessToken', 'refreshToken', 'secret', 'recoveryCodes',
];
/** The field at the top of what is logged, and up to three objects deep. */
const atEveryDepth = (field: string) => {
  const dotted = field.startsWith('[') ? field : `.${field}`;
  return [field, `*${dotted}`, `*.*${dotted}`, `*.*.*${dotted}`];
};

export const LOG_OPTIONS: LoggerOptions = {
  level: process.env.LOG_LEVEL || 'info',
  // The id of the request or job a line was written for (OPS-6).
  mixin: () => ({ ...currentContext() }),
  redact: { paths: SECRET_FIELDS.flatMap(atEveryDepth), censor: '[hidden]' },
};

const logger = pino({
  ...LOG_OPTIONS,
  ...(isDev && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:HH:MM:ss',
        ignore: 'pid,hostname',
        messageFormat: '{msg}',
      },
    },
  }),
});

export default logger;
