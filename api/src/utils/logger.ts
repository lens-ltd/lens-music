import pino from 'pino';

// The readable format needs a development package, which a server does not install.
const isDev = ['development', 'test'].includes(process.env.NODE_ENV ?? '');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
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
