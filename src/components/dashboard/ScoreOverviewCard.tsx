"use client";

import { useCallback, useEffect, useState } from "react";
import { Award, TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { MemberScore } from "@/types/database";

export interface ScoringConfigSummary {
  period_name: string;
  weight_attendance: number;
  weight_medsos: number;
  weight_achievement: number;
  weight_participation: number;
  target_medsos_reports: number;
}

interface ScoreOverviewCardProps {
  userId: string;
  initialScore: MemberScore | null;
  config: ScoringConfigSummary;
}

function getPredicate(totalScore: number) {
  if (totalScore >= 85) {
    return {
      label: "Sangat Aktif (A)",
      badgeClass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    };
  }
  if (totalScore >= 70) {
    return {
      label: "Aktif (B)",
      badgeClass: "bg-blue-50 text-genbi-blue ring-1 ring-blue-200",
    };
  }
  if (totalScore >= 55) {
    return {
      label: "Cukup Aktif (C)",
      badgeClass: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
    };
  }
  return {
    label: "Perlu Evaluasi (D)",
    badgeClass: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  };
}

export function ScoreOverviewCard({
  userId,
  initialScore,
  config,
}: ScoreOverviewCardProps) {
  const [score, setScore] = useState<MemberScore | null>(initialScore);
  const [prevScoreKey, setPrevScoreKey] = useState(
    `${userId}:${initialScore?.total_score ?? "none"}`
  );

  const nextScoreKey = `${userId}:${initialScore?.total_score ?? "none"}`;
  if (nextScoreKey !== prevScoreKey) {
    setPrevScoreKey(nextScoreKey);
    setScore(initialScore);
  }

  const refreshScore = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("v_member_scores")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (data) {
      setScore(data);
    }
  }, [userId]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`member-score-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendances",
          filter: `user_id=eq.${userId}`,
        },
        () => void refreshScore()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "medsos_reports",
          filter: `user_id=eq.${userId}`,
        },
        () => void refreshScore()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "achievements",
          filter: `user_id=eq.${userId}`,
        },
        () => void refreshScore()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "poll_votes",
          filter: `user_id=eq.${userId}`,
        },
        () => void refreshScore()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshScore, userId]);

  const totalScore = Number(score?.total_score ?? 0);
  const predicate = getPredicate(totalScore);

  const components = [
    {
      label: "Kehadiran Kegiatan",
      weightPercent: Math.round(config.weight_attendance * 100),
      value: Number(score?.score_attendance ?? 0),
      detail: `${score?.hadir_count ?? 0} kegiatan hadir disetujui`,
      barClass: "bg-bi-navy",
    },
    {
      label: "Laporan Medsos Wajib",
      weightPercent: Math.round(config.weight_medsos * 100),
      value: Number(score?.score_medsos ?? 0),
      detail: `${score?.medsos_wajib_count ?? 0} / ${config.target_medsos_reports} laporan disetujui`,
      barClass: "bg-genbi-blue",
    },
    {
      label: "Prestasi & Konten Pribadi",
      weightPercent: Math.round(config.weight_achievement * 100),
      value: Number(score?.score_achievement ?? 0),
      detail: `${score?.achievement_count ?? 0} prestasi · ${score?.medsos_pribadi_count ?? 0} konten`,
      barClass: "bg-genbi-gold",
    },
    {
      label: "Partisipasi Polling",
      weightPercent: Math.round(config.weight_participation * 100),
      value: Number(score?.score_participation ?? 0),
      detail: `${score?.poll_vote_count ?? 0} polling diikuti`,
      barClass: "bg-emerald-600",
    },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-genbi-blue">
            <TrendingUp className="h-4 w-4" />
            Skor Keaktifan · Periode {config.period_name}
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-4xl font-extrabold tracking-tight text-bi-navy">
              {totalScore.toFixed(1)}
            </span>
            <span className="text-sm font-medium text-slate-400">/ 100</span>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${predicate.badgeClass}`}
        >
          <Award className="h-3.5 w-3.5" />
          {predicate.label}
        </span>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {components.map((comp) => {
          const clamped = Math.max(0, Math.min(100, comp.value));
          return (
            <div
              key={comp.label}
              className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">
                  {comp.label}{" "}
                  <span className="font-normal text-slate-500">
                    ({comp.weightPercent}%)
                  </span>
                </span>
                <span className="font-bold text-bi-navy">
                  {clamped.toFixed(0)}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${comp.barClass}`}
                  style={{ width: `${clamped}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">{comp.detail}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

