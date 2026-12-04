import Link from "next/link";
import { CAMPUSES } from "@/lib/campuses";

export type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** Pilihan kampus untuk akun pusat. Memakai query ?kampus= sehingga disaring di server. */
export function CampusFilter({
  basePath,
  selected,
  allLabel = "Semua Kampus",
}: {
  basePath: string;
  selected?: string | null;
  allLabel?: string | null;
}) {
  const items = [
    ...(allLabel ? [{ id: null, label: allLabel }] : []),
    ...CAMPUSES.map((c) => ({ id: c.id as string, label: c.shortName })),
  ];
  return (
    <nav aria-label="Pilih kampus" className="mb-4 flex flex-wrap gap-2">
      {items.map((item) => {
        const active = (selected ?? null) === item.id;
        return (
          <Link
            key={item.id ?? "semua"}
            href={item.id ? `${basePath}?kampus=${item.id}` : basePath}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-[40px] items-center rounded-full border px-4 text-sm font-semibold ${
              active
                ? "border-bi-navy bg-bi-navy text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-genbi-blue"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
