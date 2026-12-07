CREATE TABLE IF NOT EXISTS customer_settings (
  user_id CHAR(36) PRIMARY KEY,
  booking_reminders_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  language ENUM('en','el','es') NOT NULL DEFAULT 'en',
  CONSTRAINT fk_customer_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS favourite_businesses (
  user_id CHAR(36) NOT NULL,
  business_id CHAR(36) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id,business_id),
  CONSTRAINT fk_favourite_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_favourite_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS booking_notifications (
  id CHAR(36) PRIMARY KEY,
  booking_id CHAR(36) NOT NULL,
  appointment_starts_at DATETIME NOT NULL,
  due_at DATETIME NOT NULL,
  state ENUM('pending','sending','sent','cancelled','failed') NOT NULL DEFAULT 'pending',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  claim_token CHAR(36) NULL,
  claimed_at DATETIME NULL,
  sent_at DATETIME NULL,
  UNIQUE KEY uq_booking_reminder (booking_id,appointment_starts_at),
  INDEX ix_notification_due (state,due_at),
  INDEX ix_notification_claim (claim_token),
  CONSTRAINT fk_booking_notification FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB;
