"use client";

import { CAMPUSES, JOINT_LABEL } from "@/lib/campuses";

/** Pilihan kampus tujuan untuk akun pusat. Nilai kosong berarti gabungan. */
export function CampusSelect({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (campusId: string) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="block text-sm font-semibold text-slate-700">
        Berlaku untuk kampus
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-normal focus:border-genbi-blue focus:outline-none disabled:bg-slate-100"
        >
          <option value="">{JOINT_LABEL}</option>
          {CAMPUSES.map((campus) => (
            <option key={campus.id} value={campus.id}>
              {campus.shortName}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function CampusBadge({ campusId, emptyLabel = "Gabungan" }: { campusId: string | null; emptyLabel?: string }) {
  const campus = CAMPUSES.find((c) => c.id === campusId);
  return (
    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
      {campus?.shortName ?? emptyLabel}
    </span>
  );
}
