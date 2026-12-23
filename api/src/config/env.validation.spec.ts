import { envValidationOptions, envValidationSchema } from './env.validation';

const SETTINGS = {
  DB_HOST: 'localhost',
  DB_USER: 'postgres',
  DB_NAME: 'lens',
  JWT_SECRET: 'x'.repeat(32),
  APP_URL: 'http://localhost:5173',
};
const problem = (env: object) => envValidationSchema.validate(env, envValidationOptions).error?.message;

describe('settings at start', () => {
  it('needs NODE_ENV to be stated, as one of the known environments', () => {
    expect(problem(SETTINGS)).toContain('NODE_ENV');
    expect(problem({ ...SETTINGS, NODE_ENV: 'prod' })).toContain('NODE_ENV');
    expect(problem({ ...SETTINGS, NODE_ENV: 'development' })).toBeUndefined();
  });
});
