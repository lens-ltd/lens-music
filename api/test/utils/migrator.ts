import { Client } from 'pg';

/** Runs SQL as the login that owns the tables, for what the API itself may not do. */
export const asMigrator = async (sql: string): Promise<void> => {
  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER?.replace('lens_app', 'lens_migrator'),
    password: process.env.DB_PASSWORD,
  });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
};
