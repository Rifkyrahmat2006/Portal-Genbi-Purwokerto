"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getScorePredicate } from "@/lib/portal-helpers";
import type { ScoringConfigSummary } from "@/components/dashboard/ScoreOverviewCard";
import type { MemberScore } from "@/types/database";

export interface HeroProfileSummary {
  id: string;
  nim: string;
  full_name: string;
  degree: string;
  prodi_name: string;
  division: string;
}

interface HeroDashboardCardProps {
  profile: HeroProfileSummary;
  initialScore: MemberScore | null;
  rankPosition: number | null;
  config: ScoringConfigSummary;
}

export function HeroDashboardCard({
  profile,
  initialScore,
  rankPosition,
  config,
}: HeroDashboardCardProps) {
  const [score, setScore] = useState<MemberScore | null>(initialScore);
  const [prevScoreKey, setPrevScoreKey] = useState(
    `${profile.id}:${initialScore?.total_score ?? "none"}:${initialScore?.hadir_count ?? 0}:${initialScore?.medsos_wajib_count ?? 0}:${initialScore?.achievement_count ?? 0}:${initialScore?.poll_vote_count ?? 0}`
  );

  const nextScoreKey = `${profile.id}:${initialScore?.total_score ?? "none"}:${initialScore?.hadir_count ?? 0}:${initialScore?.medsos_wajib_count ?? 0}:${initialScore?.achievement_count ?? 0}:${initialScore?.poll_vote_count ?? 0}`;
  if (nextScoreKey !== prevScoreKey) {
    setPrevScoreKey(nextScoreKey);
    setScore(initialScore);
  }

  const refreshScore = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("v_member_scores")
      .select("*")
      .eq("user_id", profile.id)
      .maybeSingle();

    if (data) {
      setScore(data);
    }
  }, [profile.id]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`hero-score-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendances",
          filter: `user_id=eq.${profile.id}`,
        },
        () => void refreshScore()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "medsos_reports",
          filter: `user_id=eq.${profile.id}`,
        },
        () => void refreshScore()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "achievements",
          filter: `user_id=eq.${profile.id}`,
        },
        () => void refreshScore()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "poll_votes",
          filter: `user_id=eq.${profile.id}`,
        },
        () => void refreshScore()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile.id, refreshScore]);

  const totalScore = Number(score?.total_score ?? 0);
  const predicate = getScorePredicate(totalScore);

  const metrics = [
    {
      label: `Kehadiran (${Math.round(config.weight_attendance * 100)}%)`,
      value: Math.round(Number(score?.score_attendance ?? 0)),
    },
    {
      label: `Medsos (${Math.round(config.weight_medsos * 100)}%)`,
      value: Math.round(Number(score?.score_medsos ?? 0)),
    },
    {
      label: `Prestasi (${Math.round(config.weight_achievement * 100)}%)`,
      value: Math.round(Number(score?.score_achievement ?? 0)),
    },
    {
      label: `Partisipasi (${Math.round(config.weight_participation * 100)}%)`,
      value: Math.round(Number(score?.score_participation ?? 0)),
    },
  ];

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#002855] via-[#003B73] to-[#005BA8] p-5 text-white shadow-md sm:p-6">
      {/* Decorative Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -bottom-16 h-56 w-56 rounded-full bg-white/10"
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        {/* Left Identity */}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-blue-100">
            Selamat datang kembali,
          </p>
          <h1 className="mt-0.5 truncate text-2xl font-extrabold tracking-tight text-white sm:text-[26px]">
            {profile.full_name}
          </h1>
          <p className="mt-1 text-xs text-blue-100/90">
            {profile.nim} • {profile.degree} - {profile.prodi_name} •{" "}
            {profile.division}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-[32px] items-center rounded-full border border-white/15 bg-white/15 px-3 py-1 text-xs font-semibold text-white">
              Predikat: {predicate.label}
            </span>

            <Link
              href={`/rapor/${profile.id}`}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-genbi-gold px-3.5 py-1 text-xs font-bold text-bi-navy shadow-xs transition-colors hover:bg-amber-400"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Rapor PDF</span>
            </Link>
          </div>
        </div>

        {/* Right Score Glass Box */}
        <div className="relative shrink-0 rounded-2xl border border-white/20 bg-white/10 px-5 py-3.5 text-center backdrop-blur-xs sm:min-w-[195px]">
          <p className="text-[10px] font-bold uppercase tracking-widest text-blue-100">
            SKOR KEAKTIFAN
          </p>
          <div className="mt-1 flex items-baseline justify-center gap-1">
            <span className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {totalScore.toFixed(1)}
            </span>
            <span className="text-xs font-semibold text-blue-200">/100</span>
          </div>
          <Link
            href="/leaderboard"
            className="mt-1 inline-flex items-center justify-center gap-0.5 text-xs font-semibold text-genbi-gold hover:underline"
          >
            <span>
              {rankPosition
                ? `Peringkat #${rankPosition} Komisariat`
                : "Lihat Peringkat"}
            </span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Bottom 4 Progress Metrics */}
      <div className="relative mt-5 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-white/15 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => {
          const pct = Math.max(0, Math.min(100, metric.value));
          return (
            <div key={metric.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-blue-100">
                  {metric.label}
                </span>
                <span className="font-bold text-white">{pct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-genbi-gold transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

