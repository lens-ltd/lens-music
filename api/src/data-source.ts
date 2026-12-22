import 'dotenv/config';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { resolveDbSsl } from './helpers/database.helper';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: process.env.DB_PORT as number | undefined,
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // Schema changes go through migrations (OPS-1); never enable synchronize.
  synchronize: false,
  entities: [`${__dirname}/**/entities/*.{ts,js}`],
  migrations: [`${__dirname}/**/migrations/*.{ts,js}`],
  ssl: resolveDbSsl(),
});
