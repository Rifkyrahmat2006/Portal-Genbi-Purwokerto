"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { EVENT_CATEGORY_LABELS } from "@/lib/event-helpers";
import {
  ACCOUNT_STATUS_LABELS,
  ACHIEVEMENT_LEVEL_LABELS,
  formatWibDateOnly,
  getScorePredicate,
} from "@/lib/portal-helpers";
import type {
  AttendanceMethod,
  AttendanceStatus,
  EventCategory,
  MemberScore,
  Tables,
} from "@/types/database";

export interface ApprovedAttendanceReportItem {
  id: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  checked_in_at: string;
  event: {
    id: string;
    title: string;
    category: EventCategory;
    location: string;
    start_time: string;
  } | null;
}

interface PrintableRaporClientProps {
  member: Tables<"profiles">;
  score: MemberScore | null;
  scoringConfig: Tables<"scoring_configs">;
  attendances: ApprovedAttendanceReportItem[];
  achievements: Tables<"achievements">[];
  ketua: { full_name: string; nim: string } | null;
  printedDateLabel: string;
  backHref: string;
}

export function PrintableRaporClient({
  member,
  score,
  scoringConfig,
  attendances,
  achievements,
  ketua,
  printedDateLabel,
  backHref,
}: PrintableRaporClientProps) {
  const scoreAtt = Number(score?.score_attendance ?? 0);
  const scoreMed = Number(score?.score_medsos ?? 0);
  const scoreAch = Number(score?.score_achievement ?? 0);
  const scorePart = Number(score?.score_participation ?? 0);
  const totalScore = Number(score?.total_score ?? 0);
  const predicate = getScorePredicate(totalScore);

  const wAtt = Number(scoringConfig.weight_attendance ?? 0.4);
  const wMed = Number(scoringConfig.weight_medsos ?? 0.3);
  const wAch = Number(scoringConfig.weight_achievement ?? 0.2);
  const wPart = Number(scoringConfig.weight_participation ?? 0.1);

  const rows = [
    {
      name: "Kehadiran Kegiatan",
      detail: `${score?.hadir_count ?? 0} kegiatan hadir disetujui`,
      weightPct: Math.round(wAtt * 100),
      rawScore: scoreAtt,
      weightedScore: scoreAtt * wAtt,
    },
    {
      name: "Laporan Media Sosial Wajib",
      detail: `${score?.medsos_wajib_count ?? 0} / ${scoringConfig.target_medsos_reports} laporan disetujui`,
      weightPct: Math.round(wMed * 100),
      rawScore: scoreMed,
      weightedScore: scoreMed * wMed,
    },
    {
      name: "Prestasi & Konten Pribadi",
      detail: `${score?.achievement_count ?? 0} prestasi · ${score?.medsos_pribadi_count ?? 0} konten pribadi`,
      weightPct: Math.round(wAch * 100),
      rawScore: scoreAch,
      weightedScore: scoreAch * wAch,
    },
    {
      name: "Partisipasi Polling & Aspirasi",
      detail: `${score?.poll_vote_count ?? 0} polling diikuti`,
      weightPct: Math.round(wPart * 100),
      rawScore: scorePart,
      weightedScore: scorePart * wPart,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-100 py-5 print:bg-white print:py-0 sm:px-4">
      {/* Action Toolbar (Hidden when printing) */}
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 sm:px-0">
        <Link
          href={backHref}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-bi-navy shadow-xs hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-genbi-blue"
        >
          <Printer className="h-4 w-4 text-genbi-gold" />
          <span>Cetak / Simpan sebagai PDF</span>
        </button>
      </div>

      {/* Printable A4 Portrait Sheet */}
      <article className="print-sheet mx-auto max-w-[210mm] border border-slate-200 bg-white p-6 text-slate-900 shadow-md sm:rounded-xl sm:p-10">
        {/* KOP SURAT RESMI */}
        <header className="border-b-4 border-double border-bi-navy pb-4">
          <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <div className="flex shrink-0 items-center gap-2">
                <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons/logo%20genbi.png"
                    alt="Logo GenBI"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons/logo%20ump.png"
                    alt="Logo UMP"
                    className="h-full w-full object-contain"
                  />
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-genbi-blue">
                  Generasi Baru Indonesia (GenBI)
                </p>
                <h1 className="text-base font-extrabold uppercase tracking-tight text-bi-navy sm:text-lg">
                  Komisariat Universitas Muhammadiyah Purwokerto
                </h1>
                <p className="text-xs font-semibold text-slate-600">
                  Kantor Perwakilan Bank Indonesia (KPwBI) Purwokerto
                </p>
              </div>
            </div>

            <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-center sm:text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Periode Evaluasi
              </p>
              <p className="text-sm font-extrabold text-bi-navy">
                {scoringConfig.period_name}
              </p>
            </div>
          </div>
        </header>

        {/* Judul Rapor */}
        <div className="mt-5 text-center">
          <h2 className="text-base font-extrabold uppercase tracking-wider text-bi-navy underline decoration-genbi-gold decoration-2 underline-offset-4">
            Rapor Evaluasi Keaktifan Anggota
          </h2>
        </div>

        {/* Identitas Lengkap Mahasiswa */}
        <section className="mt-5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-bi-navy">
            Identitas Mahasiswa
          </h3>
          <div className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
            <div className="flex justify-between gap-2 border-b border-slate-200/70 py-1 sm:justify-start">
              <span className="w-32 shrink-0 text-slate-500">Nama Lengkap</span>
              <span className="font-bold text-slate-900">
                : {member.full_name}
              </span>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/70 py-1 sm:justify-start">
              <span className="w-32 shrink-0 text-slate-500">NIM UMP</span>
              <span className="font-mono font-bold text-slate-900">
                : {member.nim}
              </span>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/70 py-1 sm:justify-start">
              <span className="w-32 shrink-0 text-slate-500">Fakultas</span>
              <span className="font-medium text-slate-800">
                : {member.faculty_name}
              </span>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/70 py-1 sm:justify-start">
              <span className="w-32 shrink-0 text-slate-500">Program Studi</span>
              <span className="font-medium text-slate-800">
                : {member.degree} - {member.prodi_name}
              </span>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/70 py-1 sm:justify-start">
              <span className="w-32 shrink-0 text-slate-500">Divisi GenBI</span>
              <span className="font-semibold text-bi-navy">
                : {member.division}
              </span>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/70 py-1 sm:justify-start">
              <span className="w-32 shrink-0 text-slate-500">Angkatan</span>
              <span className="font-medium text-slate-800">
                : GenBI {member.batch_year} (
                {ACCOUNT_STATUS_LABELS[member.status]})
              </span>
            </div>
          </div>
        </section>

        {/* Tabel Rincian Penilaian */}
        <section className="mt-5">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-bi-navy">
            Rincian Penilaian Keaktifan
          </h3>
          <div className="overflow-x-auto rounded-xl border border-slate-300">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-bi-navy text-white">
                  <th className="px-3 py-2.5 font-semibold">Komponen Penilaian</th>
                  <th className="px-3 py-2.5 text-center font-semibold">
                    Bobot
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Skor (0–100)
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Nilai Terbobot
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-900">{r.name}</p>
                      <p className="text-[11px] text-slate-500">{r.detail}</p>
                    </td>
                    <td className="px-3 py-2 text-center font-medium text-slate-700">
                      {r.weightPct}%
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-800">
                      {r.rawScore.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-bi-navy">
                      {r.weightedScore.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-bi-navy bg-slate-50">
                  <td
                    colSpan={2}
                    className="px-3 py-2.5 text-xs font-extrabold uppercase text-bi-navy"
                  >
                    Skor Akhir &amp; Predikat Keaktifan
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${predicate.badgeClass}`}
                    >
                      {predicate.label}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right text-base font-extrabold text-bi-navy">
                    {totalScore.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Ringkasan Kehadiran Disetujui */}
        <section className="mt-5">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-bi-navy">
            Ringkasan Kehadiran Kegiatan Disetujui ({attendances.length})
          </h3>
          {attendances.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500">
              Belum ada catatan kehadiran kegiatan yang disetujui pada periode
              ini.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-300">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="px-2.5 py-2 text-center">No</th>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Nama Kegiatan</th>
                    <th className="px-3 py-2">Kategori</th>
                    <th className="px-3 py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {attendances.slice(0, 15).map((item, idx) => (
                    <tr key={item.id}>
                      <td className="px-2.5 py-1.5 text-center text-slate-600">
                        {idx + 1}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">
                        {formatWibDateOnly(
                          item.event?.start_time ?? item.checked_in_at
                        )}
                      </td>
                      <td className="px-3 py-1.5 font-medium text-slate-900">
                        {item.event?.title ?? "Kegiatan GenBI UMP"}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600">
                        {item.event
                          ? EVENT_CATEGORY_LABELS[item.event.category]
                          : "-"}
                      </td>
                      <td className="px-3 py-1.5 text-center font-semibold uppercase text-emerald-700">
                        {item.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {attendances.length > 15 && (
                <p className="border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500">
                  Menampilkan 15 kehadiran terbaru dari total {attendances.length}{" "}
                  catatan disetujui.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Ringkasan Prestasi Disetujui */}
        <section className="mt-5">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-bi-navy">
            Daftar Prestasi Disetujui ({achievements.length})
          </h3>
          {achievements.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500">
              Belum ada data prestasi yang disetujui pada periode ini.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-300">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="px-2.5 py-2 text-center">No</th>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Prestasi / Lomba</th>
                    <th className="px-3 py-2">Penyelenggara</th>
                    <th className="px-3 py-2">Tingkat &amp; Capaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {achievements.map((ach, idx) => (
                    <tr key={ach.id}>
                      <td className="px-2.5 py-1.5 text-center text-slate-600">
                        {idx + 1}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">
                        {formatWibDateOnly(ach.event_date)}
                      </td>
                      <td className="px-3 py-1.5 font-medium text-slate-900">
                        {ach.title}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700">
                        {ach.organizer}
                      </td>
                      <td className="px-3 py-1.5 font-semibold text-bi-navy">
                        {ACHIEVEMENT_LEVEL_LABELS[ach.level]} ·{" "}
                        {ach.rank_achieved}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Blok Pengesahan */}
        <footer className="mt-8 flex justify-end">
          <div className="w-64 text-center text-xs">
            <p className="text-slate-700">Purwokerto, {printedDateLabel}</p>
            <p className="mt-0.5 font-semibold text-slate-800">
              Mengetahui,
            </p>
            <p className="font-bold text-bi-navy">
              Ketua Komisariat GenBI UMP
            </p>

            <div className="my-12 border-b border-dashed border-slate-300" />

            <p className="font-bold text-slate-900 underline underline-offset-2">
              {ketua?.full_name ?? "Ketua Komisariat GenBI UMP"}
            </p>
            {ketua?.nim && (
              <p className="font-mono text-[11px] text-slate-500">
                NIM. {ketua.nim}
              </p>
            )}
          </div>
        </footer>
      </article>
    </div>
  );
}

