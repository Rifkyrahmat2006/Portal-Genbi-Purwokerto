import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2";
import * as schema from "./schema";

export type Db = MySql2Database<typeof schema> & { $client: mysql.Pool };

// Disimpan di globalThis agar hot reload tidak membuka pool baru terus-menerus
const holder = globalThis as unknown as { genbiDb?: Db };

function createDb(): Db {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_USER || !DB_NAME) {
    throw new Error("Konfigurasi database (DB_USER, DB_NAME) belum diisi.");
  }

  const pool = mysql.createPool({
    host: DB_HOST ?? "127.0.0.1",
    port: Number(DB_PORT ?? 3306),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    connectionLimit: 5,
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: true,
  });

  // Server hosting tidak memakai mode ketat; tanpa ini data kepanjangan terpotong diam-diam
  pool.on("connection", (connection) => {
    connection.query(
      "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION', time_zone = '+00:00'"
    );
  });

  return drizzle(pool, { schema, mode: "default" }) as Db;
}

/** Koneksi dibuat saat pertama dipakai, agar `next build` tidak butuh database. */
export function db(): Db {
  holder.genbiDb ??= createDb();
  return holder.genbiDb;
}
