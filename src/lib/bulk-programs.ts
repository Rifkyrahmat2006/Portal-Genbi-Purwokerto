// Membaca tempelan massal: satu baris satu prodi, "Fakultas | Jenjang | Program Studi".
// Pemisah boleh "|", ";" atau tab (hasil salin dari Excel). Dipakai untuk pratinjau dan di server.

export const DEGREES = ["D3", "D4", "S1", "S2", "S3", "Profesi"] as const;
export const MAX_BULK_LINES = 500;

export interface ProgramRow {
  faculty: string;
  degree: (typeof DEGREES)[number];
  name: string;
}

export function parseBulkPrograms(input: string) {
  const rows: ProgramRow[] = [];
  const errors: { line: number; text: string; reason: string }[] = [];
  const seen = new Set<string>();
  let duplicates = 0;

  input.split(/\r?\n/).forEach((raw, index) => {
    const text = raw.trim();
    if (!text) return;
    const fail = (reason: string) => errors.push({ line: index + 1, text: text.slice(0, 120), reason });

    const parts = text.split(/\s*[|;\t]\s*/).map((part) => part.trim().replace(/\s+/g, " "));
    if (parts.length !== 3 || parts.some((part) => !part)) return fail("Harus berisi 3 kolom: Fakultas, Jenjang, Program Studi.");
    const [faculty, rawDegree, name] = parts;
    // Baris judul dari Excel dilewati
    if (/^fakultas$/i.test(faculty) && /^jenjang$/i.test(rawDegree)) return;
    const degree = DEGREES.find((d) => d.toLowerCase() === rawDegree.toLowerCase());
    if (!degree) return fail(`Jenjang harus salah satu dari ${DEGREES.join(", ")}.`);
    if (faculty.length > 150 || name.length > 150) return fail("Nama maksimal 150 karakter.");

    const key = `${faculty}|${degree}|${name}`.toLowerCase();
    if (seen.has(key)) {
      duplicates += 1;
      return;
    }
    seen.add(key);
    rows.push({ faculty, degree, name });
  });

  return { rows, errors, duplicates };
}
