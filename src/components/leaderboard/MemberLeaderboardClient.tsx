"use client";

import { useMemo, useState } from "react";
import { Crown, Filter, Medal, Search, Trophy } from "lucide-react";
import { umpAcademicData } from "@/lib/auth-helpers";
import { getScorePredicate } from "@/lib/portal-helpers";
import type { MemberScore } from "@/types/database";

interface MemberLeaderboardClientProps {
  currentUserId: string;
  currentUserDivision: string;
  periodName: string;
  scores: MemberScore[];
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function MemberLeaderboardClient({
  currentUserId,
  currentUserDivision,
  periodName,
  scores,
}: MemberLeaderboardClientProps) {
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const overallRankIndex = useMemo(
    () => scores.findIndex((s) => s.user_id === currentUserId),
    [scores, currentUserId]
  );
  const myScoreRow =
    overallRankIndex >= 0 ? scores[overallRankIndex] : null;

  const filteredScores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scores.filter((row) => {
      if (divisionFilter !== "all" && row.division !== divisionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.full_name.toLowerCase().includes(q) ||
        row.nim.toLowerCase().includes(q) ||
        row.division.toLowerCase().includes(q) ||
        row.prodi_name.toLowerCase().includes(q)
      );
    });
  }, [scores, divisionFilter, searchQuery]);

  const topThree = filteredScores.slice(0, 3);

  const podiumStyles = [
    {
      rank: 1,
      orderCls: "md:order-2 md:-mt-3",
      cardCls:
        "border-amber-300 bg-gradient-to-b from-amber-50/90 via-white to-white ring-2 ring-genbi-gold/40",
      badgeCls: "bg-genbi-gold text-bi-navy",
      avatarCls: "bg-bi-navy text-white ring-4 ring-genbi-gold/70",
      icon: Crown,
      label: "Peringkat #1",
    },
    {
      rank: 2,
      orderCls: "md:order-1",
      cardCls: "border-slate-300 bg-gradient-to-b from-slate-100/80 to-white",
      badgeCls: "bg-slate-200 text-slate-800",
      avatarCls: "bg-slate-700 text-white ring-2 ring-slate-300",
      icon: Medal,
      label: "Peringkat #2",
    },
    {
      rank: 3,
      orderCls: "md:order-3",
      cardCls:
        "border-orange-200 bg-gradient-to-b from-orange-50/70 to-white",
      badgeCls: "bg-orange-100 text-orange-800",
      avatarCls: "bg-amber-800 text-white ring-2 ring-orange-200",
      icon: Medal,
      label: "Peringkat #3",
    },
  ] as const;

  return (
    <div className="space-y-5">
      {/* Header & Peringkat Saya */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
              <Trophy className="h-3.5 w-3.5 text-genbi-gold" />
              <span>Leaderboard Keaktifan · Periode {periodName}</span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
              Peringkat Keaktifan Anggota GenBI UMP
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Pemeringkatan real-time berdasarkan kehadiran kegiatan, laporan
              medsos, prestasi, dan partisipasi polling.
            </p>
          </div>

          {myScoreRow ? (
            <div className="shrink-0 rounded-2xl border border-blue-200 bg-gradient-to-br from-bi-navy to-genbi-blue p-4 text-white shadow-sm sm:min-w-[210px]">
              <p className="text-[11px] font-medium text-blue-100">
                Posisi Anda Saat Ini
              </p>
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <span className="text-2xl font-extrabold text-genbi-gold">
                  #{overallRankIndex + 1}
                </span>
                <span className="text-xs text-blue-100">
                  dari {scores.length} anggota
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-white">
                Skor Total: {Number(myScoreRow.total_score).toFixed(1)} ·{" "}
                {getScorePredicate(Number(myScoreRow.total_score)).shortLabel}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              Divisi Anda: <span className="font-bold">{currentUserDivision}</span>
            </div>
          )}
        </div>
      </section>

      {/* Filter Divisi & Cari */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama anggota, NIM, atau prodi..."
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3.5 pl-10 text-sm outline-none focus:border-genbi-blue focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 sm:w-72">
          <Filter className="h-4 w-4 shrink-0 text-slate-400" />
          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            aria-label="Filter Divisi GenBI UMP"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-bi-navy outline-none focus:border-genbi-blue"
          >
            <option value="all">Semua Divisi ({scores.length})</option>
            {umpAcademicData.divisi_genbi.map((div) => (
              <option key={div.kode} value={div.nama}>
                {div.nama}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Podium Top 3 */}
      {topThree.length > 0 && (
        <section aria-label="Podium Top 3" className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end">
          {topThree.map((member, index) => {
            const style = podiumStyles[index];
            const Icon = style.icon;
            const total = Number(member.total_score ?? 0);
            const predicate = getScorePredicate(total);
            const isMe = member.user_id === currentUserId;

            return (
              <article
                key={member.user_id}
                className={`relative rounded-2xl border p-5 text-center shadow-sm ${style.orderCls} ${style.cardCls} ${
                  isMe ? "ring-2 ring-genbi-blue" : ""
                }`}
              >
                <div className="flex items-center justify-center">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${style.badgeCls}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{style.label}</span>
                  </span>
                </div>

                <div className="mt-4 flex justify-center">
                  {member.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={member.avatar_url}
                      alt={member.full_name}
                      className={`h-16 w-16 rounded-full object-cover ${style.avatarCls}`}
                    />
                  ) : (
                    <div
                      className={`flex h-16 w-16 items-center justify-center rounded-full text-lg font-extrabold ${style.avatarCls}`}
                    >
                      {getInitials(member.full_name)}
                    </div>
                  )}
                </div>

                <h2 className="mt-3 truncate text-base font-bold text-slate-900">
                  {member.full_name}
                  {isMe && (
                    <span className="ml-1.5 rounded-full bg-genbi-blue px-2 py-0.5 text-[10px] font-bold text-white">
                      Anda
                    </span>
                  )}
                </h2>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {member.nim} · {member.division}
                </p>

                <div className="mt-3 inline-flex items-baseline gap-1 rounded-xl bg-slate-100/80 px-3.5 py-1.5">
                  <span className="text-2xl font-extrabold text-bi-navy">
                    {total.toFixed(1)}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    / 100
                  </span>
                </div>

                <div className="mt-2">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${predicate.badgeClass}`}
                  >
                    {predicate.label}
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Tabel Peringkat Lengkap */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-bi-navy">
            Daftar Peringkat Lengkap
          </h2>
          <span className="text-xs font-medium text-slate-500">
            {filteredScores.length} anggota
          </span>
        </div>

        {filteredScores.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
            Belum ada data peringkat untuk filter divisi atau kata kunci ini.
          </p>
        ) : (
          <>
            {/* Mobile List (< 768px) */}
            <div className="mt-4 space-y-2.5 md:hidden">
              {filteredScores.map((row, idx) => {
                const total = Number(row.total_score ?? 0);
                const predicate = getScorePredicate(total);
                const isMe = row.user_id === currentUserId;

                return (
                  <article
                    key={row.user_id}
                    className={`rounded-xl border p-3.5 ${
                      isMe
                        ? "border-genbi-blue bg-blue-50/70 ring-1 ring-genbi-blue/40"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                            idx === 0
                              ? "bg-genbi-gold text-bi-navy"
                              : idx === 1
                                ? "bg-slate-200 text-slate-800"
                                : idx === 2
                                  ? "bg-orange-100 text-orange-800"
                                  : "bg-white text-slate-600 ring-1 ring-slate-200"
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {row.full_name}{" "}
                            {isMe && (
                              <span className="ml-1 rounded bg-genbi-blue px-1.5 py-0.5 text-[10px] font-bold text-white">
                                Anda
                              </span>
                            )}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {row.nim} · {row.division}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-base font-extrabold text-bi-navy">
                          {total.toFixed(1)}
                        </p>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${predicate.badgeClass}`}
                        >
                          {predicate.grade}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-4 gap-1.5 border-t border-slate-200/80 pt-2 text-center text-[10px] text-slate-600">
                      <div>
                        <p className="text-slate-400">Hadir</p>
                        <p className="font-bold text-slate-800">
                          {Number(row.score_attendance).toFixed(0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Medsos</p>
                        <p className="font-bold text-slate-800">
                          {Number(row.score_medsos).toFixed(0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Prestasi</p>
                        <p className="font-bold text-slate-800">
                          {Number(row.score_achievement).toFixed(0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Polling</p>
                        <p className="font-bold text-slate-800">
                          {Number(row.score_participation).toFixed(0)}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-3 text-center">Rank</th>
                    <th className="px-4 py-3">Anggota</th>
                    <th className="px-4 py-3">Divisi</th>
                    <th className="px-3 py-3 text-center">Kehadiran</th>
                    <th className="px-3 py-3 text-center">Medsos</th>
                    <th className="px-3 py-3 text-center">Prestasi</th>
                    <th className="px-3 py-3 text-center">Polling</th>
                    <th className="px-4 py-3 text-right">Skor Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredScores.map((row, idx) => {
                    const total = Number(row.total_score ?? 0);
                    const predicate = getScorePredicate(total);
                    const isMe = row.user_id === currentUserId;

                    return (
                      <tr
                        key={row.user_id}
                        className={
                          isMe
                            ? "bg-blue-50/80 font-medium ring-1 ring-inset ring-genbi-blue/30"
                            : "hover:bg-slate-50/70"
                        }
                      >
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg px-2 text-xs font-extrabold ${
                              idx === 0
                                ? "bg-genbi-gold text-bi-navy"
                                : idx === 1
                                  ? "bg-slate-200 text-slate-800"
                                  : idx === 2
                                    ? "bg-orange-100 text-orange-800"
                                    : "text-slate-600"
                            }`}
                          >
                            #{idx + 1}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {row.avatar_url ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={row.avatar_url}
                                alt={row.full_name}
                                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bi-navy text-xs font-bold text-white">
                                {getInitials(row.full_name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-900">
                                {row.full_name}
                                {isMe && (
                                  <span className="ml-1.5 rounded-full bg-genbi-blue px-2 py-0.5 text-[10px] font-bold text-white">
                                    Anda
                                  </span>
                                )}
                              </p>
                              <p className="truncate font-mono text-xs text-slate-500">
                                {row.nim} · {row.prodi_name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {row.division}
                        </td>
                        <td className="px-3 py-3 text-center text-xs font-semibold text-slate-700">
                          {Number(row.score_attendance).toFixed(0)}
                        </td>
                        <td className="px-3 py-3 text-center text-xs font-semibold text-slate-700">
                          {Number(row.score_medsos).toFixed(0)}
                        </td>
                        <td className="px-3 py-3 text-center text-xs font-semibold text-slate-700">
                          {Number(row.score_achievement).toFixed(0)}
                        </td>
                        <td className="px-3 py-3 text-center text-xs font-semibold text-slate-700">
                          {Number(row.score_participation).toFixed(0)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-col items-end">
                            <span className="text-sm font-extrabold text-bi-navy">
                              {total.toFixed(1)}
                            </span>
                            <span
                              className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${predicate.badgeClass}`}
                            >
                              {predicate.label}
                            </span>
                          </div>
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

