CREATE TABLE `achievements` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`title` varchar(200) NOT NULL,
	`organizer` varchar(200) NOT NULL,
	`level` enum('universitas','kabupaten','provinsi','nasional','internasional') NOT NULL DEFAULT 'universitas',
	`rank_achieved` varchar(100) NOT NULL,
	`event_date` date NOT NULL,
	`certificate_url` varchar(255) NOT NULL,
	`verification_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`admin_notes` text,
	`verified_by` char(36),
	`verified_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `achievements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `announcements` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20),
	`title` varchar(200) NOT NULL,
	`content` text NOT NULL,
	`target_type` enum('all','division') NOT NULL DEFAULT 'all',
	`target_divisions` json,
	`is_pinned` boolean NOT NULL DEFAULT false,
	`attachment_url` varchar(500),
	`expires_at` datetime(3),
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `announcements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `attendances` (
	`id` char(36) NOT NULL,
	`event_id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`status` enum('hadir','izin','sakit','alpha') NOT NULL DEFAULT 'hadir',
	`method` enum('qr_scan','manual','selfie_gps') NOT NULL DEFAULT 'qr_scan',
	`proof_url` varchar(255),
	`checkin_latitude` double,
	`checkin_longitude` double,
	`distance_meters` decimal(8,2),
	`notes` text,
	`verification_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`admin_notes` text,
	`verified_by` char(36),
	`verified_at` datetime(3),
	`checked_in_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `attendances_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_attendance_event_user` UNIQUE(`event_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `busyness_records` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`type` enum('magang','kkn','kerja','organisasi','pertukaran_pelajar','lainnya') NOT NULL DEFAULT 'magang',
	`institution_name` varchar(200) NOT NULL,
	`start_date` date NOT NULL,
	`end_date` date,
	`description` text,
	`proof_url` varchar(255),
	`verification_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`admin_notes` text,
	`verified_by` char(36),
	`verified_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `busyness_records_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `campuses` (
	`id` varchar(20) NOT NULL,
	`name` varchar(150) NOT NULL,
	CONSTRAINT `campuses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `credentials` (
	`user_id` char(36) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `credentials_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `event_targets` (
	`event_id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	CONSTRAINT `event_targets_event_id_user_id_pk` PRIMARY KEY(`event_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20),
	`title` varchar(200) NOT NULL,
	`description` text,
	`category` enum('rapat','proker','kegiatan_bi','nasional','lainnya') NOT NULL DEFAULT 'proker',
	`location` varchar(255) NOT NULL,
	`latitude` double,
	`longitude` double,
	`radius_meters` int NOT NULL DEFAULT 100,
	`start_time` datetime(3) NOT NULL,
	`end_time` datetime(3) NOT NULL,
	`qr_token` char(32) NOT NULL,
	`qr_expires_at` datetime(3),
	`target_type` enum('all','division','specific') NOT NULL DEFAULT 'all',
	`target_divisions` json,
	`is_mandatory` boolean NOT NULL DEFAULT true,
	`points_weight` int NOT NULL DEFAULT 10,
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `events_id` PRIMARY KEY(`id`),
	CONSTRAINT `events_qr_token_unique` UNIQUE(`qr_token`)
);
--> statement-breakpoint
CREATE TABLE `medsos_reports` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`period_month` char(7) NOT NULL,
	`report_type` enum('wajib','pribadi') NOT NULL,
	`target_id` char(36),
	`platform` varchar(30) NOT NULL,
	`post_url` varchar(500),
	`proof_url` varchar(255),
	`description` text,
	`verification_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`admin_notes` text,
	`verified_by` char(36),
	`verified_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `medsos_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `medsos_targets` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20),
	`platform` enum('instagram','tiktok','youtube','linkedin','x','lainnya') NOT NULL,
	`account_name` varchar(150) NOT NULL,
	`account_handle` varchar(150) NOT NULL,
	`account_url` varchar(500),
	`instruction` text,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `medsos_targets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `poll_options` (
	`id` char(36) NOT NULL,
	`poll_id` char(36) NOT NULL,
	`option_text` varchar(255) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `poll_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `poll_votes` (
	`id` char(36) NOT NULL,
	`poll_id` char(36) NOT NULL,
	`option_id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`voted_at` datetime(3) NOT NULL,
	CONSTRAINT `poll_votes_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_vote_poll_user` UNIQUE(`poll_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `polls` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20),
	`title` varchar(200) NOT NULL,
	`description` text,
	`target_type` enum('all','division') NOT NULL DEFAULT 'all',
	`target_divisions` json,
	`is_anonymous` boolean NOT NULL DEFAULT false,
	`is_active` boolean NOT NULL DEFAULT true,
	`closes_at` datetime(3),
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `polls_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20),
	`nim` varchar(20) NOT NULL,
	`full_name` varchar(150) NOT NULL,
	`faculty_code` varchar(30) NOT NULL,
	`faculty_name` varchar(150) NOT NULL,
	`prodi_code` varchar(30) NOT NULL,
	`prodi_name` varchar(150) NOT NULL,
	`degree` varchar(5) NOT NULL DEFAULT 'S1',
	`division` varchar(100) NOT NULL,
	`batch_year` int NOT NULL,
	`whatsapp` varchar(20),
	`personal_email` varchar(190),
	`avatar_url` varchar(255),
	`role` enum('member','admin','super_admin') NOT NULL DEFAULT 'member',
	`status` enum('pending','active','inactive','rejected') NOT NULL DEFAULT 'pending',
	`approved_by` char(36),
	`approved_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `profiles_nim_unique` UNIQUE(`nim`)
);
--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`bucket_key` varchar(190) NOT NULL,
	`hits` int NOT NULL,
	`reset_at` datetime(3) NOT NULL,
	CONSTRAINT `rate_limits_bucket_key` PRIMARY KEY(`bucket_key`)
);
--> statement-breakpoint
CREATE TABLE `scoring_configs` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20),
	`period_name` varchar(30) NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`weight_attendance` decimal(4,2) NOT NULL DEFAULT 0.4,
	`weight_medsos` decimal(4,2) NOT NULL DEFAULT 0.3,
	`weight_achievement` decimal(4,2) NOT NULL DEFAULT 0.2,
	`weight_participation` decimal(4,2) NOT NULL DEFAULT 0.1,
	`target_medsos_reports` int NOT NULL DEFAULT 12,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `scoring_configs_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_scoring_period` UNIQUE(`campus_id`,`period_name`),
	CONSTRAINT `weights_sum_check` CHECK(weight_attendance + weight_medsos + weight_achievement + weight_participation = 1.00)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` char(64) NOT NULL,
	`user_id` char(36) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `sessions_token_hash` PRIMARY KEY(`token_hash`)
);
--> statement-breakpoint
ALTER TABLE `achievements` ADD CONSTRAINT `achievements_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `achievements` ADD CONSTRAINT `achievements_verified_by_profiles_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `announcements` ADD CONSTRAINT `announcements_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `announcements` ADD CONSTRAINT `announcements_created_by_profiles_id_fk` FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `attendances` ADD CONSTRAINT `attendances_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `attendances` ADD CONSTRAINT `attendances_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `attendances` ADD CONSTRAINT `attendances_verified_by_profiles_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `busyness_records` ADD CONSTRAINT `busyness_records_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `busyness_records` ADD CONSTRAINT `busyness_records_verified_by_profiles_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credentials` ADD CONSTRAINT `credentials_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_targets` ADD CONSTRAINT `event_targets_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_targets` ADD CONSTRAINT `event_targets_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `events` ADD CONSTRAINT `events_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `events` ADD CONSTRAINT `events_created_by_profiles_id_fk` FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `medsos_reports` ADD CONSTRAINT `medsos_reports_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `medsos_reports` ADD CONSTRAINT `medsos_reports_target_id_medsos_targets_id_fk` FOREIGN KEY (`target_id`) REFERENCES `medsos_targets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `medsos_reports` ADD CONSTRAINT `medsos_reports_verified_by_profiles_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `medsos_targets` ADD CONSTRAINT `medsos_targets_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `poll_options` ADD CONSTRAINT `poll_options_poll_id_polls_id_fk` FOREIGN KEY (`poll_id`) REFERENCES `polls`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `poll_votes` ADD CONSTRAINT `poll_votes_poll_id_polls_id_fk` FOREIGN KEY (`poll_id`) REFERENCES `polls`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `poll_votes` ADD CONSTRAINT `poll_votes_option_id_poll_options_id_fk` FOREIGN KEY (`option_id`) REFERENCES `poll_options`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `poll_votes` ADD CONSTRAINT `poll_votes_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `polls` ADD CONSTRAINT `polls_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `polls` ADD CONSTRAINT `polls_created_by_profiles_id_fk` FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `profiles` ADD CONSTRAINT `profiles_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `scoring_configs` ADD CONSTRAINT `scoring_configs_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_achievements_user` ON `achievements` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_attendances_user` ON `attendances` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_busyness_user` ON `busyness_records` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_events_start_time` ON `events` (`start_time`);--> statement-breakpoint
CREATE INDEX `idx_medsos_user_month` ON `medsos_reports` (`user_id`,`period_month`);--> statement-breakpoint
CREATE INDEX `idx_profiles_status` ON `profiles` (`status`);--> statement-breakpoint
CREATE INDEX `idx_profiles_division` ON `profiles` (`division`);--> statement-breakpoint
CREATE INDEX `idx_sessions_user` ON `sessions` (`user_id`);