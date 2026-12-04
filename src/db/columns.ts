import { customType } from "drizzle-orm/mysql-core";

/** DATETIME(3) disimpan dalam UTC, dibaca aplikasi sebagai string ISO. */
export const isoDateTime = customType<{ data: string; driverData: string }>({
  dataType: () => "datetime(3)",
  toDriver(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error("Tanggal tidak valid.");
    return date.toISOString().slice(0, 23).replace("T", " ");
  },
  fromDriver: (value) => `${String(value).replace(" ", "T")}Z`,
});

/** MariaDB menyimpan JSON sebagai teks, jadi hasil baca bisa berupa string. */
export const stringArray = customType<{ data: string[]; driverData: string }>({
  dataType: () => "json",
  toDriver: (value) => JSON.stringify(value),
  fromDriver: (value) => (typeof value === "string" ? JSON.parse(value) : value),
});
