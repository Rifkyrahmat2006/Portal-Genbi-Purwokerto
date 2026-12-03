"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCheck, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/types/database";

export interface PollOptionItem {
  id: string;
  poll_id: string;
  option_text: string;
  sort_order: number;
}

export interface PollVoteItem {
  id: string;
  poll_id: string;
  option_id: string;
  user_id: string;
}

export interface ActivePollData
  extends Pick<
    Tables<"polls">,
    | "id"
    | "title"
    | "description"
    | "is_anonymous"
    | "closes_at"
    | "target_type"
    | "target_divisions"
  > {
  options: PollOptionItem[];
}

interface ActivePollsCardProps {
  userId: string;
  polls: ActivePollData[];
  initialVotes: PollVoteItem[];
}

function formatCloseDate(isoString: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(isoString));
}

export function ActivePollsCard({
  userId,
  polls,
  initialVotes,
}: ActivePollsCardProps) {
  const router = useRouter();
  const [votes, setVotes] = useState<PollVoteItem[]>(initialVotes);
  const [prevUserId, setPrevUserId] = useState(userId);
  const [submittingPollId, setSubmittingPollId] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);

  if (userId !== prevUserId) {
    setPrevUserId(userId);
    setVotes(initialVotes);
  }

  useEffect(() => {
    if (polls.length === 0) return;

    const pollIds = new Set(polls.map((p) => p.id));
    const supabase = createClient();

    const channel = supabase
      .channel(`active-polls-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "poll_votes",
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const newVote = payload.new as PollVoteItem;
            if (!pollIds.has(newVote.poll_id)) return;
            setVotes((prev) => {
              if (
                prev.some(
                  (v) =>
                    v.id === newVote.id ||
                    (v.poll_id === newVote.poll_id &&
                      v.user_id === newVote.user_id)
                )
              ) {
                return prev;
              }
              return [...prev, newVote];
            });
          } else if (payload.eventType === "DELETE") {
            const oldVote = payload.old as Partial<PollVoteItem>;
            if (oldVote.id) {
              setVotes((prev) => prev.filter((v) => v.id !== oldVote.id));
            }
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [polls, userId]);

  async function handleVote(pollId: string, optionId: string) {
    setVoteError(null);
    setSubmittingPollId(pollId);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("poll_votes")
        .insert({
          poll_id: pollId,
          option_id: optionId,
          user_id: userId,
        })
        .select("id, poll_id, option_id, user_id")
        .single();

      if (error) {
        if (error.code === "23505") {
          setVoteError("Anda sudah memberikan suara pada polling ini.");
        } else {
          setVoteError(
            "Gagal menyimpan suara. Silakan muat ulang halaman dan coba lagi."
          );
        }
        return;
      }

      if (data) {
        setVotes((prev) => {
          if (prev.some((v) => v.poll_id === pollId && v.user_id === userId)) {
            return prev;
          }
          return [...prev, data];
        });
      }
      router.refresh();
    } catch {
      setVoteError("Terjadi gangguan jaringan saat mengirim suara.");
    } finally {
      setSubmittingPollId(null);
    }
  }

  const firstClosingPoll = polls.find((p) => Boolean(p.closes_at));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-genbi-gold" />
          <h2 className="text-base font-bold text-bi-navy">Polling Aktif</h2>
        </div>

        {firstClosingPoll?.closes_at ? (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            Ditutup {formatCloseDate(firstClosingPoll.closes_at)}
          </span>
        ) : (
          <span className="text-xs font-medium text-slate-400">
            {polls.length} terbuka
          </span>
        )}
      </div>

      {voteError && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {voteError}
        </p>
      )}

      {polls.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-sm text-slate-500">
          Belum ada polling aktif saat ini.
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          {polls.map((poll) => {
            const pollVotes = votes.filter((v) => v.poll_id === poll.id);
            const totalVotes = pollVotes.length;
            const userVote = pollVotes.find((v) => v.user_id === userId);
            const hasVoted = Boolean(userVote);
            const isSubmitting = submittingPollId === poll.id;

            return (
              <div key={poll.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {poll.title}
                    </h3>
                    {poll.description && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        {poll.description}
                      </p>
                    )}
                  </div>
                  {hasVoted && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-genbi-blue">
                      {totalVotes} suara
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {poll.options.map((option) => {
                    const optionCount = pollVotes.filter(
                      (v) => v.option_id === option.id
                    ).length;
                    const percentage =
                      totalVotes > 0
                        ? Math.round((optionCount / totalVotes) * 100)
                        : 0;
                    const isUserChoice = userVote?.option_id === option.id;

                    if (hasVoted) {
                      return (
                        <div
                          key={option.id}
                          className={`relative overflow-hidden rounded-xl border px-3.5 py-2.5 ${
                            isUserChoice
                              ? "border-genbi-blue bg-white"
                              : "border-slate-200 bg-slate-50/50"
                          }`}
                        >
                          <div
                            className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                              isUserChoice
                                ? "bg-genbi-blue/15"
                                : "bg-slate-200/50"
                            }`}
                            style={{ width: `${percentage}%` }}
                          />
                          <div className="relative flex items-center justify-between gap-3 text-xs sm:text-sm">
                            <span
                              className={`flex items-center gap-2 font-medium ${
                                isUserChoice ? "text-bi-navy" : "text-slate-700"
                              }`}
                            >
                              {isUserChoice && (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-genbi-blue" />
                              )}
                              <span>{option.option_text}</span>
                            </span>
                            <span className="shrink-0 text-xs font-bold text-bi-navy">
                              {percentage}% ({optionCount})
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleVote(poll.id, option.id)}
                        className="group flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 transition-colors hover:border-genbi-blue hover:bg-blue-50/30 disabled:opacity-60 sm:text-sm"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300 group-hover:border-genbi-blue" />
                          <span>{option.option_text}</span>
                        </span>
                        {isSubmitting ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-genbi-blue" />
                        ) : (
                          <span className="shrink-0 text-xs font-medium text-slate-400 group-hover:text-genbi-blue">
                            Pilih
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] text-slate-400">
                  {hasVoted
                    ? `Suara Anda telah tercatat${poll.closes_at ? ` • Ditutup ${formatCloseDate(poll.closes_at)}` : ""}.`
                    : "Klik salah satu opsi di atas untuk memberikan suara Anda."}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
