CREATE TABLE `data_migrations` (
	`name` varchar(80) NOT NULL,
	`applied_at` datetime(3) NOT NULL,
	CONSTRAINT `data_migrations_name` PRIMARY KEY(`name`)
);
--> statement-breakpoint
CREATE TABLE `divisions` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20) NOT NULL,
	`name` varchar(100) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `divisions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_division` UNIQUE(`campus_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `faculties` (
	`id` char(36) NOT NULL,
	`campus_id` varchar(20) NOT NULL,
	`code` varchar(30) NOT NULL,
	`name` varchar(150) NOT NULL,
	CONSTRAINT `faculties_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_faculty_name` UNIQUE(`campus_id`,`name`),
	CONSTRAINT `uq_faculty_code` UNIQUE(`campus_id`,`code`)
);
--> statement-breakpoint
CREATE TABLE `study_programs` (
	`id` char(36) NOT NULL,
	`faculty_id` char(36) NOT NULL,
	`code` varchar(30) NOT NULL,
	`name` varchar(150) NOT NULL,
	`degree` varchar(5) NOT NULL DEFAULT 'S1',
	CONSTRAINT `study_programs_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_program` UNIQUE(`faculty_id`,`degree`,`name`)
);
--> statement-breakpoint
ALTER TABLE `campuses` ADD `short_name` varchar(30) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `campuses` ADD `leader_name` varchar(150);--> statement-breakpoint
ALTER TABLE `campuses` ADD `latitude` double;--> statement-breakpoint
ALTER TABLE `campuses` ADD `longitude` double;--> statement-breakpoint
ALTER TABLE `campuses` ADD `email_domains` json;--> statement-breakpoint
ALTER TABLE `profiles` ADD `campus_email` varchar(190);--> statement-breakpoint
ALTER TABLE `profiles` ADD CONSTRAINT `profiles_campus_email_unique` UNIQUE(`campus_email`);--> statement-breakpoint
ALTER TABLE `divisions` ADD CONSTRAINT `divisions_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `faculties` ADD CONSTRAINT `faculties_campus_id_campuses_id_fk` FOREIGN KEY (`campus_id`) REFERENCES `campuses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `study_programs` ADD CONSTRAINT `study_programs_faculty_id_faculties_id_fk` FOREIGN KEY (`faculty_id`) REFERENCES `faculties`(`id`) ON DELETE cascade ON UPDATE no action;