export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  if (!process.env.DB_USER) return;

  const { prepareDatabase } = await import("./server/startup");
  try {
    await prepareDatabase();
    console.log("Database siap.");
  } catch (error) {
    console.error("Gagal menyiapkan database:", error);
  }
}
