CREATE TABLE IF NOT EXISTS auth_users (
	id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
	username VARCHAR(50) NOT NULL,
	display_name VARCHAR(100) NOT NULL,
	email VARCHAR(254) NOT NULL,
	password_hash VARCHAR(255) NOT NULL,
	email_verified_at DATETIME NULL DEFAULT NULL,
	status ENUM('pending', 'active', 'disabled', 'suspended') NOT NULL DEFAULT 'pending',
	role ENUM('member', 'admin') NOT NULL DEFAULT 'member',
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	last_login_at DATETIME NULL DEFAULT NULL,
	PRIMARY KEY (id),
	UNIQUE KEY auth_users_username_unique (username),
	UNIQUE KEY auth_users_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_tokens (
	token_hash BINARY(32) NOT NULL,
	user_id BIGINT UNSIGNED NOT NULL,
	purpose ENUM('verify_email', 'reset_password', 'remember_me') NOT NULL,
	expires_at DATETIME NOT NULL,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	used_at DATETIME NULL DEFAULT NULL,
	PRIMARY KEY (token_hash),
	KEY auth_tokens_user_purpose (user_id, purpose),
	KEY auth_tokens_expiry (expires_at),
	CONSTRAINT auth_tokens_user_fk FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_rate_limits (
	key_hash BINARY(32) NOT NULL,
	attempts INT UNSIGNED NOT NULL,
	window_started_at DATETIME NOT NULL,
	blocked_until DATETIME NULL DEFAULT NULL,
	PRIMARY KEY (key_hash),
	KEY auth_rate_limits_window (window_started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_invites (
	token_hash BINARY(32) NOT NULL,
	email VARCHAR(254) NOT NULL,
	invited_by BIGINT UNSIGNED NULL DEFAULT NULL,
	expires_at DATETIME NOT NULL,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	used_at DATETIME NULL DEFAULT NULL,
	PRIMARY KEY (token_hash),
	KEY auth_invites_expiry (expires_at),
	CONSTRAINT auth_invites_admin_fk FOREIGN KEY (invited_by) REFERENCES auth_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
