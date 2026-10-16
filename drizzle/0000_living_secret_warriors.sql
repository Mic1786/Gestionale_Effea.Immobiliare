CREATE TABLE `effea_state` (
	`id` text PRIMARY KEY DEFAULT 'main' NOT NULL,
	`owner_user_id` text NOT NULL,
	`data_json` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL
);
