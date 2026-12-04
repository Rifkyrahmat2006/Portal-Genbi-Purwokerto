/** Rumus skor keaktifan 0–100 (sebelumnya view SQL v_member_scores). Fungsi murni. */

export interface ScoreCounts {
  hadir_count: number;
  medsos_wajib_count: number;
  medsos_pribadi_count: number;
  achievement_count: number;
  poll_vote_count: number;
}

export interface ScoreWeights {
  weight_attendance: number;
  weight_medsos: number;
  weight_achievement: number;
  weight_participation: number;
  target_medsos_reports: number;
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const cap = (value: number) => Math.min(100, value);

export function computeScores(
  counts: ScoreCounts,
  weights: ScoreWeights,
  totals: { mandatoryEvents: number; polls: number }
) {
  const attendance = cap((counts.hadir_count / Math.max(totals.mandatoryEvents, 1)) * 100);
  const medsos = cap((counts.medsos_wajib_count / Math.max(weights.target_medsos_reports, 1)) * 100);
  const achievement = cap(counts.achievement_count * 40 + counts.medsos_pribadi_count * 15);
  const participation = cap((counts.poll_vote_count / Math.max(totals.polls, 1)) * 100);

  return {
    score_attendance: round2(attendance),
    score_medsos: round2(medsos),
    score_achievement: round2(achievement),
    score_participation: round2(participation),
    total_score: round2(
      weights.weight_attendance * attendance +
        weights.weight_medsos * medsos +
        weights.weight_achievement * achievement +
        weights.weight_participation * participation
    ),
  };
}
