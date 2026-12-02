"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  FileSpreadsheet,
  Filter,
  Printer,
  Search,
} from "lucide-react";
import { umpAcademicData } from "@/lib/auth-helpers";
import { getScorePredicate } from "@/lib/portal-helpers";
import type { MemberScore } from "@/types/database";

interface AdminRaporClientProps {
  scores: MemberScore[];
  periodName: string;
}

export function AdminRaporClient({ scores, periodName }: AdminRaporClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState<"all" | "A" | "B" | "C" | "D">(
    "all"
  );

  const summary = useMemo(() => {
    const totalMembers = scores.length;
    const sum = scores.reduce((acc, s) => acc + Number(s.total_score ?? 0), 0);
    const avg = totalMembers > 0 ? sum / totalMembers : 0;
    const gradeA = scores.filter(
      (s) => getScorePredicate(Number(s.total_score ?? 0)).grade === "A"
    ).length;
    const gradeD = scores.filter(
      (s) => getScorePredicate(Number(s.total_score ?? 0)).grade === "D"
    ).length;

    return { totalMembers, avg, gradeA, gradeD };
  }, [scores]);

  const filteredScores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scores.filter((row) => {
      if (divisionFilter !== "all" && row.division !== divisionFilter) {
        return false;
      }
      if (gradeFilter !== "all") {
        const pred = getScorePredicate(Number(row.total_score ?? 0));
        if (pred.grade !== gradeFilter) return false;
      }
      if (!q) return true;
      return (
        row.full_name.toLowerCase().includes(q) ||
        row.nim.toLowerCase().includes(q) ||
        row.faculty_name.toLowerCase().includes(q) ||
        row.prodi_name.toLowerCase().includes(q) ||
        row.division.toLowerCase().includes(q)
      );
    });
  }, [scores, searchQuery, divisionFilter, gradeFilter]);

  function handleExportExcel() {
    const exportRows = filteredScores.map((row, idx) => {
      const total = Number(row.total_score ?? 0);
      const pred = getScorePredicate(total);
      return {
        Peringkat: idx + 1,
        NIM: row.nim,
        "Nama Lengkap": row.full_name,
        Fakultas: row.faculty_name,
        "Program Studi": row.prodi_name,
        Divisi: row.division,
        "Hadir Disetujui": row.hadir_count,
        "Medsos Wajib Disetujui": row.medsos_wajib_count,
        "Konten Pribadi Disetujui": row.medsos_pribadi_count,
        "Prestasi Disetujui": row.achievement_count,
        "Polling Diikuti": row.poll_vote_count,
        "Skor Kehadiran (0-100)": Number(row.score_attendance ?? 0),
        "Skor Medsos (0-100)": Number(row.score_medsos ?? 0),
        "Skor Prestasi (0-100)": Number(row.score_achievement ?? 0),
        "Skor Partisipasi (0-100)": Number(row.score_participation ?? 0),
        "Skor Total (0-100)": total,
        Predikat: pred.label,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Nilai GenBI");

    const periodSlug = periodName.replace(/[^a-zA-Z0-9]+/g, "-");
    XLSX.writeFile(
      workbook,
      `rekap-nilai-keaktifan-genbi-ump-${periodSlug || "periode"}.xlsx`
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-genbi-blue">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Rekap Evaluasi · Periode {periodName}</span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
              Rekap Nilai &amp; Rapor Evaluasi Anggota
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Pantau rekapitulasi skor keaktifan seluruh anggota, cetak rapor
              PDF resmi per anggota, atau ekspor rekap nilai ke Excel.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredScores.length === 0}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Rekap Nilai Excel (.xlsx)</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-500">
              Anggota Dinilai
            </p>
            <p className="mt-1 text-2xl font-extrabold text-bi-navy">
              {summary.totalMembers}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
            <p className="text-[11px] font-medium text-genbi-blue">
              Rata-rata Skor
            </p>
            <p className="mt-1 text-2xl font-extrabold text-bi-navy">
              {summary.avg.toFixed(1)}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-[11px] font-medium text-emerald-700">
              Sangat Aktif (A)
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-900">
              {summary.gradeA}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
            <p className="text-[11px] font-medium text-rose-700">
              Perlu Evaluasi (D)
            </p>
            <p className="mt-1 text-2xl font-extrabold text-rose-900">
              {summary.gradeD}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari Nama, NIM, Prodi, atau Divisi..."
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3.5 pl-10 text-sm outline-none focus:border-genbi-blue focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-4">
          <Filter className="h-4 w-4 shrink-0 text-slate-400" />
          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-genbi-blue"
          >
            <option value="all">Semua Divisi</option>
            {umpAcademicData.divisi_genbi.map((div) => (
              <option key={div.kode} value={div.nama}>
                {div.nama}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={gradeFilter}
            onChange={(e) =>
              setGradeFilter(
                e.target.value as "all" | "A" | "B" | "C" | "D"
              )
            }
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-genbi-blue"
          >
            <option value="all">Semua Predikat</option>
            <option value="A">Sangat Aktif (A)</option>
            <option value="B">Aktif (B)</option>
            <option value="C">Cukup Aktif (C)</option>
            <option value="D">Perlu Evaluasi (D)</option>
          </select>
        </div>
      </section>

      {/* Tabel Rekap */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        {filteredScores.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
            Tidak ada data nilai anggota yang sesuai filter.
          </p>
        ) : (
          <>
            {/* Mobile Cards (< 768px) */}
            <div className="space-y-3 md:hidden">
              {filteredScores.map((row, idx) => {
                const total = Number(row.total_score ?? 0);
                const pred = getScorePredicate(total);

                return (
                  <article
                    key={row.user_id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          #{idx + 1} · {row.full_name}
                        </p>
                        <p className="font-mono text-xs text-slate-500">
                          {row.nim} · {row.division}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pred.badgeClass}`}
                      >
                        {total.toFixed(1)} ({pred.grade})
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600">
                      <span>
                        Hadir: {row.hadir_count} · Medsos:{" "}
                        {row.medsos_wajib_count} · Prestasi:{" "}
                        {row.achievement_count}
                      </span>
                      <Link
                        href={`/rapor/${row.user_id}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-bi-navy px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Printer className="h-3.5 w-3.5 text-genbi-gold" />
                        <span>Rapor</span>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-3 text-center">No</th>
                    <th className="px-4 py-3">Anggota</th>
                    <th className="px-3 py-3">Divisi</th>
                    <th className="px-3 py-3 text-center">Hadir</th>
                    <th className="px-3 py-3 text-center">Medsos</th>
                    <th className="px-3 py-3 text-center">Prestasi</th>
                    <th className="px-3 py-3 text-center">Polling</th>
                    <th className="px-3 py-3 text-right">Skor Total</th>
                    <th className="px-4 py-3 text-right">Rapor PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredScores.map((row, idx) => {
                    const total = Number(row.total_score ?? 0);
                    const pred = getScorePredicate(total);

                    return (
                      <tr key={row.user_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 text-center text-xs font-bold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">
                            {row.full_name}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {row.nim} · {row.prodi_name}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-700">
                          {row.division}
                        </td>
                        <td className="px-3 py-3 text-center text-xs text-slate-700">
                          <span className="font-bold text-slate-900">
                            {Number(row.score_attendance).toFixed(0)}
                          </span>{" "}
                          <span className="text-slate-400">
                            ({row.hadir_count})
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center text-xs text-slate-700">
                          <span className="font-bold text-slate-900">
                            {Number(row.score_medsos).toFixed(0)}
                          </span>{" "}
                          <span className="text-slate-400">
                            ({row.medsos_wajib_count})
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center text-xs text-slate-700">
                          <span className="font-bold text-slate-900">
                            {Number(row.score_achievement).toFixed(0)}
                          </span>{" "}
                          <span className="text-slate-400">
                            ({row.achievement_count})
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center text-xs text-slate-700">
                          <span className="font-bold text-slate-900">
                            {Number(row.score_participation).toFixed(0)}
                          </span>{" "}
                          <span className="text-slate-400">
                            ({row.poll_vote_count})
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex flex-col items-end">
                            <span className="text-sm font-extrabold text-bi-navy">
                              {total.toFixed(1)}
                            </span>
                            <span
                              className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${pred.badgeClass}`}
                            >
                              {pred.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/rapor/${row.user_id}`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-bi-navy px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-genbi-blue"
                          >
                            <Printer className="h-3.5 w-3.5 text-genbi-gold" />
                            <span>Cetak Rapor</span>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

