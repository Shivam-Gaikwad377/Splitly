import { Pool } from "pg";
import { env } from "./env";

export const pool = new Pool({
    host: env.db.host,
    port: env.db.port,
    database: env.db.name,
    user: env.db.user,
    password: env.db.password,
    ssl: env.db.sslCa
        ? { ca: env.db.sslCa, rejectUnauthorized: true }
        : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
});