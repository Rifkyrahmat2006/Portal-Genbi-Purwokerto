// Tipe diturunkan langsung dari skema Drizzle agar tidak perlu disinkronkan manual
import type * as schema from "@/db/schema";

export type UserRole = (typeof schema.USER_ROLES)[number];
export type AccountStatus = (typeof schema.ACCOUNT_STATUSES)[number];
export type EventCategory = (typeof schema.EVENT_CATEGORIES)[number];
export type AttendanceStatus = (typeof schema.ATTENDANCE_STATUSES)[number];
export type AttendanceMethod = (typeof schema.ATTENDANCE_METHODS)[number];
export type VerificationStatus = (typeof schema.VERIFICATION_STATUSES)[number];
export type AchievementLevel = (typeof schema.ACHIEVEMENT_LEVELS)[number];
export type BusynessType = (typeof schema.BUSYNESS_TYPES)[number];
export type EventTargetType = (typeof schema.EVENT_TARGET_TYPES)[number];
export type AudienceTargetType = (typeof schema.AUDIENCE_TARGET_TYPES)[number];
export type MedsosPlatform = (typeof schema.MEDSOS_PLATFORMS)[number];
export type MedsosReportType = (typeof schema.MEDSOS_REPORT_TYPES)[number];

type TableMap = {
  campuses: typeof schema.campuses;
  profiles: typeof schema.profiles;
  faculties: typeof schema.faculties;
  study_programs: typeof schema.studyPrograms;
  divisions: typeof schema.divisions;
  scoring_configs: typeof schema.scoringConfigs;
  events: typeof schema.events;
  event_targets: typeof schema.eventTargets;
  attendances: typeof schema.attendances;
  medsos_targets: typeof schema.medsosTargets;
  medsos_reports: typeof schema.medsosReports;
  achievements: typeof schema.achievements;
  busyness_records: typeof schema.busynessRecords;
  announcements: typeof schema.announcements;
  polls: typeof schema.polls;
  poll_options: typeof schema.pollOptions;
  poll_votes: typeof schema.pollVotes;
};

export type Tables<T extends keyof TableMap> = TableMap[T]["$inferSelect"];

export interface MemberScore {
  campus_id: string | null;
  user_id: string;
  nim: string;
  full_name: string;
  faculty_name: string;
  prodi_name: string;
  division: string;
  avatar_url: string | null;
  hadir_count: number;
  medsos_wajib_count: number;
  medsos_pribadi_count: number;
  achievement_count: number;
  poll_vote_count: number;
  score_attendance: number;
  score_medsos: number;
  score_achievement: number;
  score_participation: number;
  total_score: number;
}

export type { CampusId } from "@/lib/campuses";
export type Campus = Tables<"campuses">;
