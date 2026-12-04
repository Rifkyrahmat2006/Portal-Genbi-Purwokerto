CREATE TABLE `google_accounts` (
	`user_id` char(36) NOT NULL,
	`subject` varchar(64) NOT NULL,
	`email` varchar(190) NOT NULL,
	`linked_at` datetime(3) NOT NULL,
	CONSTRAINT `google_accounts_user_id` PRIMARY KEY(`user_id`),
	CONSTRAINT `google_accounts_subject_unique` UNIQUE(`subject`)
);
--> statement-breakpoint
ALTER TABLE `google_accounts` ADD CONSTRAINT `google_accounts_user_id_profiles_id_fk` FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON DELETE cascade ON UPDATE no action;