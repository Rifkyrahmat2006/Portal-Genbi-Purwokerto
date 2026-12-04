import { randomBytes, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  decimal,
  double,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  unique,
  varchar,
} from "drizzle-orm/mysql-core";
import { isoDateTime, stringArray } from "./columns";

export const USER_ROLES = ["member", "admin", "super_admin"] as const;
export const ACCOUNT_STATUSES = ["pending", "active", "inactive", "rejected"] as const;
export const EVENT_CATEGORIES = ["rapat", "proker", "kegiatan_bi", "nasional", "lainnya"] as const;
export const ATTENDANCE_STATUSES = ["hadir", "izin", "sakit", "alpha"] as const;
export const ATTENDANCE_METHODS = ["qr_scan", "manual", "selfie_gps"] as const;
export const VERIFICATION_STATUSES = ["pending", "approved", "rejected"] as const;
export const ACHIEVEMENT_LEVELS = ["universitas", "kabupaten", "provinsi", "nasional", "internasional"] as const;
export const BUSYNESS_TYPES = ["magang", "kkn", "kerja", "organisasi", "pertukaran_pelajar", "lainnya"] as const;
export const EVENT_TARGET_TYPES = ["all", "division", "specific"] as const;
export const AUDIENCE_TARGET_TYPES = ["all", "division"] as const;
export const MEDSOS_PLATFORMS = ["instagram", "tiktok", "youtube", "linkedin", "x", "lainnya"] as const;
export const MEDSOS_REPORT_TYPES = ["wajib", "pribadi"] as const;

const now = () => new Date().toISOString();

// Kolom dibuat lewat fungsi karena setiap tabel butuh builder sendiri
const id = () => char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID());
const createdAt = () => isoDateTime("created_at").notNull().$defaultFn(now);
const updatedAt = () => isoDateTime("updated_at").notNull().$defaultFn(now).$onUpdateFn(now);
const campusRef = () => varchar("campus_id", { length: 20 }).references(() => campuses.id);
const profileRef = (name: string) => char(name, { length: 36 }).references(() => profiles.id, { onDelete: "set null" });
const ownerRef = () =>
  char("user_id", { length: 36 }).notNull().references(() => profiles.id, { onDelete: "cascade" });
const verification = () => ({
  verification_status: mysqlEnum("verification_status", VERIFICATION_STATUSES).notNull().default("pending"),
  admin_notes: text("admin_notes"),
  verified_by: profileRef("verified_by"),
  verified_at: isoDateTime("verified_at"),
});
const weight = (name: string, value: number) =>
  decimal(name, { precision: 4, scale: 2, mode: "number" }).notNull().default(value);

export const campuses = mysqlTable("campuses", {
  id: varchar("id", { length: 20 }).primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  short_name: varchar("short_name", { length: 30 }).notNull().default(""),
  leader_name: varchar("leader_name", { length: 150 }),
  latitude: double("latitude"),
  longitude: double("longitude"),
  // Domain email mahasiswa yang diterima saat registrasi; kosong berarti belum dibatasi
  email_domains: stringArray("email_domains"),
});

export const faculties = mysqlTable(
  "faculties",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    campus_id: varchar("campus_id", { length: 20 }).notNull().references(() => campuses.id),
    code: varchar("code", { length: 30 }).notNull(),
    name: varchar("name", { length: 150 }).notNull(),
  },
  (t) => [unique("uq_faculty_name").on(t.campus_id, t.name), unique("uq_faculty_code").on(t.campus_id, t.code)]
);

export const studyPrograms = mysqlTable(
  "study_programs",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    faculty_id: char("faculty_id", { length: 36 }).notNull().references(() => faculties.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 30 }).notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    degree: varchar("degree", { length: 5 }).notNull().default("S1"),
  },
  (t) => [unique("uq_program").on(t.faculty_id, t.degree, t.name)]
);

export const divisions = mysqlTable(
  "divisions",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    campus_id: varchar("campus_id", { length: 20 }).notNull().references(() => campuses.id),
    name: varchar("name", { length: 100 }).notNull(),
    sort_order: int("sort_order").notNull().default(0),
  },
  (t) => [unique("uq_division").on(t.campus_id, t.name)]
);

/** Penanda pekerjaan data yang hanya boleh dijalankan sekali. */
export const dataMigrations = mysqlTable("data_migrations", {
  name: varchar("name", { length: 80 }).primaryKey(),
  applied_at: isoDateTime("applied_at").notNull().$defaultFn(() => new Date().toISOString()),
});

export const profiles = mysqlTable(
  "profiles",
  {
    id: id(),
    campus_id: campusRef(),
    nim: varchar("nim", { length: 20 }).notNull().unique(),
    full_name: varchar("full_name", { length: 150 }).notNull(),
    faculty_code: varchar("faculty_code", { length: 30 }).notNull(),
    faculty_name: varchar("faculty_name", { length: 150 }).notNull(),
    prodi_code: varchar("prodi_code", { length: 30 }).notNull(),
    prodi_name: varchar("prodi_name", { length: 150 }).notNull(),
    degree: varchar("degree", { length: 5 }).notNull().default("S1"),
    division: varchar("division", { length: 100 }).notNull(),
    batch_year: int("batch_year").notNull(),
    whatsapp: varchar("whatsapp", { length: 20 }),
    personal_email: varchar("personal_email", { length: 190 }),
    campus_email: varchar("campus_email", { length: 190 }).unique(),
    avatar_url: varchar("avatar_url", { length: 255 }),
    role: mysqlEnum("role", USER_ROLES).notNull().default("member"),
    status: mysqlEnum("status", ACCOUNT_STATUSES).notNull().default("pending"),
    approved_by: char("approved_by", { length: 36 }),
    approved_at: isoDateTime("approved_at"),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("idx_profiles_status").on(t.status), index("idx_profiles_division").on(t.division)]
);

// Dipisah dari profiles agar hash PIN tidak ikut terbawa saat profil dikirim ke browser
export const credentials = mysqlTable("credentials", {
  user_id: char("user_id", { length: 36 }).primaryKey().references(() => profiles.id, { onDelete: "cascade" }),
  password_hash: varchar("password_hash", { length: 255 }).notNull(),
  updated_at: updatedAt(),
});

/** Akun Google yang sudah ditautkan pemiliknya. `subject` adalah ID permanen dari Google. */
export const googleAccounts = mysqlTable("google_accounts", {
  user_id: char("user_id", { length: 36 }).primaryKey().references(() => profiles.id, { onDelete: "cascade" }),
  subject: varchar("subject", { length: 64 }).notNull().unique(),
  email: varchar("email", { length: 190 }).notNull(),
  linked_at: isoDateTime("linked_at").notNull().$defaultFn(now),
});

export const notifications = mysqlTable(
  "notifications",
  {
    id: id(),
    user_id: ownerRef(),
    title: varchar("title", { length: 200 }).notNull(),
    body: varchar("body", { length: 300 }).notNull(),
    url: varchar("url", { length: 200 }).notNull(),
    // Satu kejadian hanya diberitahukan sekali ke satu orang
    dedupe_key: varchar("dedupe_key", { length: 120 }).notNull(),
    read_at: isoDateTime("read_at"),
    created_at: createdAt(),
  },
  (t) => [unique("uq_notification_dedupe").on(t.user_id, t.dedupe_key), index("idx_notification_user").on(t.user_id, t.created_at)]
);

export const pushSubscriptions = mysqlTable(
  "push_subscriptions",
  {
    // Alamat push terlalu panjang untuk indeks unik, jadi dipakai hash-nya
    endpoint_hash: char("endpoint_hash", { length: 64 }).primaryKey(),
    user_id: ownerRef(),
    endpoint: text("endpoint").notNull(),
    p256dh: varchar("p256dh", { length: 200 }).notNull(),
    auth: varchar("auth", { length: 100 }).notNull(),
    created_at: createdAt(),
  },
  (t) => [index("idx_push_user").on(t.user_id)]
);

export const appSettings = mysqlTable("app_settings", {
  name: varchar("name", { length: 40 }).primaryKey(),
  value: text("value").notNull(),
});

export const sessions = mysqlTable(
  "sessions",
  {
    token_hash: char("token_hash", { length: 64 }).primaryKey(),
    user_id: ownerRef(),
    expires_at: isoDateTime("expires_at").notNull(),
    created_at: createdAt(),
  },
  (t) => [index("idx_sessions_user").on(t.user_id)]
);

export const rateLimits = mysqlTable("rate_limits", {
  bucket_key: varchar("bucket_key", { length: 190 }).primaryKey(),
  hits: int("hits").notNull(),
  reset_at: isoDateTime("reset_at").notNull(),
});

export const scoringConfigs = mysqlTable(
  "scoring_configs",
  {
    id: id(),
    campus_id: campusRef(),
    period_name: varchar("period_name", { length: 30 }).notNull(),
    is_active: boolean("is_active").notNull().default(true),
    weight_attendance: weight("weight_attendance", 0.4),
    weight_medsos: weight("weight_medsos", 0.3),
    weight_achievement: weight("weight_achievement", 0.2),
    weight_participation: weight("weight_participation", 0.1),
    target_medsos_reports: int("target_medsos_reports").notNull().default(12),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    unique("uq_scoring_period").on(t.campus_id, t.period_name),
    check(
      "weights_sum_check",
      sql`weight_attendance + weight_medsos + weight_achievement + weight_participation = 1.00`
    ),
  ]
);

export const events = mysqlTable(
  "events",
  {
    id: id(),
    campus_id: campusRef(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    category: mysqlEnum("category", EVENT_CATEGORIES).notNull().default("proker"),
    location: varchar("location", { length: 255 }).notNull(),
    latitude: double("latitude"),
    longitude: double("longitude"),
    radius_meters: int("radius_meters").notNull().default(100),
    start_time: isoDateTime("start_time").notNull(),
    end_time: isoDateTime("end_time").notNull(),
    qr_token: char("qr_token", { length: 32 }).notNull().unique().$defaultFn(() => randomBytes(16).toString("hex")),
    qr_expires_at: isoDateTime("qr_expires_at"),
    target_type: mysqlEnum("target_type", EVENT_TARGET_TYPES).notNull().default("all"),
    target_divisions: stringArray("target_divisions"),
    is_mandatory: boolean("is_mandatory").notNull().default(true),
    points_weight: int("points_weight").notNull().default(10),
    created_by: profileRef("created_by"),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("idx_events_start_time").on(t.start_time)]
);

export const eventTargets = mysqlTable(
  "event_targets",
  {
    event_id: char("event_id", { length: 36 }).notNull().references(() => events.id, { onDelete: "cascade" }),
    user_id: ownerRef(),
  },
  (t) => [primaryKey({ columns: [t.event_id, t.user_id] })]
);

export const attendances = mysqlTable(
  "attendances",
  {
    id: id(),
    event_id: char("event_id", { length: 36 }).notNull().references(() => events.id, { onDelete: "cascade" }),
    user_id: ownerRef(),
    status: mysqlEnum("status", ATTENDANCE_STATUSES).notNull().default("hadir"),
    method: mysqlEnum("method", ATTENDANCE_METHODS).notNull().default("qr_scan"),
    proof_url: varchar("proof_url", { length: 255 }),
    checkin_latitude: double("checkin_latitude"),
    checkin_longitude: double("checkin_longitude"),
    distance_meters: decimal("distance_meters", { precision: 8, scale: 2, mode: "number" }),
    notes: text("notes"),
    ...verification(),
    checked_in_at: isoDateTime("checked_in_at").notNull().$defaultFn(now),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [unique("uq_attendance_event_user").on(t.event_id, t.user_id), index("idx_attendances_user").on(t.user_id)]
);

export const medsosTargets = mysqlTable("medsos_targets", {
  id: id(),
  campus_id: campusRef(),
  platform: mysqlEnum("platform", MEDSOS_PLATFORMS).notNull(),
  account_name: varchar("account_name", { length: 150 }).notNull(),
  account_handle: varchar("account_handle", { length: 150 }).notNull(),
  account_url: varchar("account_url", { length: 500 }),
  instruction: text("instruction"),
  is_active: boolean("is_active").notNull().default(true),
  created_at: createdAt(),
});

export const medsosReports = mysqlTable(
  "medsos_reports",
  {
    id: id(),
    user_id: ownerRef(),
    period_month: char("period_month", { length: 7 }).notNull(),
    report_type: mysqlEnum("report_type", MEDSOS_REPORT_TYPES).notNull(),
    target_id: char("target_id", { length: 36 }).references(() => medsosTargets.id, { onDelete: "set null" }),
    platform: varchar("platform", { length: 30 }).notNull(),
    post_url: varchar("post_url", { length: 500 }),
    proof_url: varchar("proof_url", { length: 255 }),
    description: text("description"),
    ...verification(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("idx_medsos_user_month").on(t.user_id, t.period_month)]
);

export const achievements = mysqlTable(
  "achievements",
  {
    id: id(),
    user_id: ownerRef(),
    title: varchar("title", { length: 200 }).notNull(),
    organizer: varchar("organizer", { length: 200 }).notNull(),
    level: mysqlEnum("level", ACHIEVEMENT_LEVELS).notNull().default("universitas"),
    rank_achieved: varchar("rank_achieved", { length: 100 }).notNull(),
    event_date: date("event_date", { mode: "string" }).notNull(),
    certificate_url: varchar("certificate_url", { length: 255 }).notNull(),
    ...verification(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("idx_achievements_user").on(t.user_id)]
);

export const busynessRecords = mysqlTable(
  "busyness_records",
  {
    id: id(),
    user_id: ownerRef(),
    type: mysqlEnum("type", BUSYNESS_TYPES).notNull().default("magang"),
    institution_name: varchar("institution_name", { length: 200 }).notNull(),
    start_date: date("start_date", { mode: "string" }).notNull(),
    end_date: date("end_date", { mode: "string" }),
    description: text("description"),
    proof_url: varchar("proof_url", { length: 255 }),
    ...verification(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("idx_busyness_user").on(t.user_id)]
);

export const announcements = mysqlTable("announcements", {
  id: id(),
  campus_id: campusRef(),
  title: varchar("title", { length: 200 }).notNull(),
  content: text("content").notNull(),
  target_type: mysqlEnum("target_type", AUDIENCE_TARGET_TYPES).notNull().default("all"),
  target_divisions: stringArray("target_divisions"),
  is_pinned: boolean("is_pinned").notNull().default(false),
  attachment_url: varchar("attachment_url", { length: 500 }),
  expires_at: isoDateTime("expires_at"),
  created_by: profileRef("created_by"),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

export const polls = mysqlTable("polls", {
  id: id(),
  campus_id: campusRef(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  target_type: mysqlEnum("target_type", AUDIENCE_TARGET_TYPES).notNull().default("all"),
  target_divisions: stringArray("target_divisions"),
  is_anonymous: boolean("is_anonymous").notNull().default(false),
  is_active: boolean("is_active").notNull().default(true),
  closes_at: isoDateTime("closes_at"),
  created_by: profileRef("created_by"),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

export const pollOptions = mysqlTable("poll_options", {
  id: id(),
  poll_id: char("poll_id", { length: 36 }).notNull().references(() => polls.id, { onDelete: "cascade" }),
  option_text: varchar("option_text", { length: 255 }).notNull(),
  sort_order: int("sort_order").notNull().default(0),
});

export const pollVotes = mysqlTable(
  "poll_votes",
  {
    id: id(),
    poll_id: char("poll_id", { length: 36 }).notNull().references(() => polls.id, { onDelete: "cascade" }),
    option_id: char("option_id", { length: 36 }).notNull().references(() => pollOptions.id, { onDelete: "cascade" }),
    user_id: ownerRef(),
    voted_at: isoDateTime("voted_at").notNull().$defaultFn(now),
  },
  (t) => [unique("uq_vote_poll_user").on(t.poll_id, t.user_id)]
);
