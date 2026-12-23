import * as Joi from 'joi';
import { corsOriginsSchema, requireHttpSettings } from './http.config';

const requiredInProduction = Joi.string().when('NODE_ENV', {
  is: 'production',
  then: Joi.required(),
  otherwise: Joi.optional().allow(''),
});

/**
 * Every environment variable the API reads (OPS-2). The app refuses to boot
 * when a required one is missing, instead of failing on the first request
 * that needs it.
 */
export const envValidationSchema = Joi.object({
  // Stated, never assumed: left out, a public site would run with local settings.
  NODE_ENV: Joi.string().valid('development', 'test', 'staging', 'production').required(),
  PORT: Joi.number().port().default(8080),
  LOG_LEVEL: Joi.string().optional(),

  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().allow('').default(''),
  DB_NAME: Joi.string().required(),
  DB_SSL: Joi.string().valid('true', 'false').optional(),
  // The certificate the database server must prove itself with: the text, or a file's path.
  DB_SSL_CA: Joi.string().optional().allow(''),
  // Accept any certificate in production. A stopgap; it is logged at every start.
  DB_SSL_ALLOW_UNVERIFIED: Joi.string().valid('true', 'false').optional().allow(''),
  // `false` once a deploy step runs `npm run migration:run` (SEC-21).
  DB_MIGRATE_ON_BOOT: Joi.string().valid('true', 'false').optional().allow(''),

  JWT_SECRET: Joi.string().min(32).required(),
  APP_URL: Joi.string().uri().required(),
  // The addresses the site is served from, comma-separated.
  CORS_ORIGINS: corsOriginsSchema.optional(),
  // Locks the keys of authenticator apps in the database (SEC-12). Losing it
  // means everyone sets up two-step sign-in again.
  MFA_ENCRYPTION_KEY: Joi.string().optional().allow(''),
  // How many proxies are in front of the API (SEC-1).
  TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(10).optional(),
  // Answer 400 to a field the API does not know, instead of dropping it (SEC-4).
  // Turn on once the log shows no "Unknown fields in a request".
  REFUSE_UNKNOWN_FIELDS: Joi.string().valid('true', 'false').optional().allow(''),
  LOGO_URL: Joi.string().uri().optional().allow(''),

  CLOUDINARY_CLOUD_NAME: requiredInProduction,
  CLOUDINARY_API_KEY: requiredInProduction,
  CLOUDINARY_API_SECRET: requiredInProduction,

  RESEND_API_KEY: requiredInProduction,
  RESEND_FROM_EMAIL: requiredInProduction,

  INVITATION_EXPIRES_IN_DAYS: Joi.number().integer().positive().default(7),
  PASSWORD_RESET_EXPIRES_IN_MINUTES: Joi.number().integer().positive().default(60),

  ADMIN_EMAIL: Joi.string().email().optional().allow(''),
  // Read by `npm run seed` only, to create the first admin.
  ADMIN_INITIAL_PASSWORD: Joi.string().optional().allow(''),

  // The Lens DDEX party id. Optional until a DDEX recipient is onboarded
  // (DDEX-8); without it, generating a message fails with a clear error.
  DDEX_SENDER_DPID: Joi.string().pattern(/^PADPIDA[a-zA-Z0-9]+$/).optional().allow(''),
  // The legal name Lens sends messages under.
  DDEX_SENDER_NAME: Joi.string().optional().allow(''),

  // Where built delivery packages are kept. Defaults to a folder in the
  // system temp directory, which does not survive a redeploy.
  DELIVERY_PACKAGE_DIR: Joi.string().optional().allow(''),
  // `cloudinary` keeps them in private storage instead.
  DELIVERY_PACKAGE_STORAGE: Joi.string().valid('disk', 'cloudinary').default('disk'),

  // Host names delivery partners may be reached at, separated by commas. No
  // other host is contacted, whatever a partner's settings say. Credentials
  // are in variables that start with PARTNER_ and are named on the partner.
  PARTNER_HOSTS: Joi.string().optional().allow(''),

  // Whether owners can ask to be paid (MONEY-7). Off until Lens Music is ready to pay.
  PAYOUTS_ENABLED: Joi.string().valid('true', 'false').optional().allow(''),

  // The Lens ISRC registrant (ID-2). Without both, tracks keep the ISRC the
  // artist typed or none, and a release without codes is held before delivery.
  ISRC_COUNTRY: Joi.string().length(2).optional().allow(''),
  ISRC_REGISTRANT: Joi.string().length(3).optional().allow(''),

  // Days between submission and the earliest release date offered as
  // "as soon as possible" (WIZ-29).
  RELEASE_LEAD_TIME_DAYS: Joi.number().integer().min(0).max(90).default(7),
}).custom(requireHttpSettings);

export const envValidationOptions = { allowUnknown: true, abortEarly: false };
