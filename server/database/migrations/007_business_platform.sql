-- Additive, rerunnable migration. Run against the existing application database.
CREATE TABLE IF NOT EXISTS business_settings (
 business_id CHAR(36) PRIMARY KEY,
 settings JSON NOT NULL,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS business_audit (
 id CHAR(36) PRIMARY KEY,business_id CHAR(36) NOT NULL,actor_id CHAR(36) NOT NULL,
 action VARCHAR(80) NOT NULL,details JSON NOT NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX ix_audit_business(business_id,created_at),
 FOREIGN KEY (business_id) REFERENCES businesses(id),FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS business_invites (
 id CHAR(36) PRIMARY KEY,business_id CHAR(36) NOT NULL,email VARCHAR(254) NOT NULL,
 access_role ENUM('manager','staff') NOT NULL,token_hash BINARY(32) NOT NULL UNIQUE,
 expires_at DATETIME NOT NULL,accepted_at DATETIME NULL,
 FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS business_resources (
 id CHAR(36) PRIMARY KEY,business_id CHAR(36) NOT NULL,location_id CHAR(36) NOT NULL,
 name VARCHAR(120) NOT NULL,active BOOLEAN NOT NULL DEFAULT TRUE,
 FOREIGN KEY (business_id) REFERENCES businesses(id),FOREIGN KEY (location_id) REFERENCES locations(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS booking_resources (
 booking_id CHAR(36) PRIMARY KEY,resource_id CHAR(36) NOT NULL,
 FOREIGN KEY (booking_id) REFERENCES bookings(id),FOREIGN KEY (resource_id) REFERENCES business_resources(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS business_customer_notes (
 business_id CHAR(36) NOT NULL,customer_user_id CHAR(36) NOT NULL,note VARCHAR(2000) NOT NULL,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 PRIMARY KEY(business_id,customer_user_id),FOREIGN KEY(business_id) REFERENCES businesses(id),FOREIGN KEY(customer_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS loyalty_accounts (
 program_id CHAR(36) NOT NULL,customer_user_id CHAR(36) NOT NULL,balance INT NOT NULL DEFAULT 0,
 PRIMARY KEY(program_id,customer_user_id),FOREIGN KEY(program_id) REFERENCES loyalty_programs(id),FOREIGN KEY(customer_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS loyalty_visits (
 id CHAR(36) PRIMARY KEY,program_id CHAR(36) NOT NULL,customer_user_id CHAR(36) NOT NULL,
 booking_id CHAR(36) NULL UNIQUE,source ENUM('booking','qr','nfc') NOT NULL,
 state ENUM('requested','validated','rejected') NOT NULL DEFAULT 'requested',
 validated_by CHAR(36) NULL,validated_at DATETIME NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX ix_visit_customer(program_id,customer_user_id,state),
 FOREIGN KEY(program_id) REFERENCES loyalty_programs(id),FOREIGN KEY(customer_user_id) REFERENCES users(id),FOREIGN KEY(booking_id) REFERENCES bookings(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS loyalty_ledger (
 id CHAR(36) PRIMARY KEY,program_id CHAR(36) NOT NULL,customer_user_id CHAR(36) NOT NULL,
 visit_id CHAR(36) NULL UNIQUE,delta INT NOT NULL,kind ENUM('stamp','redemption','adjustment') NOT NULL,
 actor_id CHAR(36) NOT NULL,reason VARCHAR(240) NOT NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(program_id) REFERENCES loyalty_programs(id),FOREIGN KEY(customer_user_id) REFERENCES users(id),FOREIGN KEY(visit_id) REFERENCES loyalty_visits(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS loyalty_redemptions (
 id CHAR(36) PRIMARY KEY,program_id CHAR(36) NOT NULL,customer_user_id CHAR(36) NOT NULL,
 token_hash BINARY(32) NOT NULL UNIQUE,stamps_required SMALLINT UNSIGNED NOT NULL,
 expires_at DATETIME NOT NULL,redeemed_at DATETIME NULL,redeemed_by CHAR(36) NULL,
 FOREIGN KEY(program_id) REFERENCES loyalty_programs(id),FOREIGN KEY(customer_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS loyalty_scans (
 id CHAR(36) PRIMARY KEY,business_id CHAR(36) NOT NULL,customer_user_id CHAR(36) NOT NULL,
 source ENUM('qr','nfc') NOT NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX ix_scan_business(business_id,created_at),FOREIGN KEY(business_id) REFERENCES businesses(id),FOREIGN KEY(customer_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS business_notifications (
 id CHAR(36) PRIMARY KEY,user_id CHAR(36) NOT NULL,title VARCHAR(160) NOT NULL,message VARCHAR(2000) NOT NULL,
 read_at DATETIME NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS onsite_payments (
 booking_id CHAR(36) PRIMARY KEY,amount_cents INT UNSIGNED NOT NULL,recorded_by CHAR(36) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(booking_id) REFERENCES bookings(id),FOREIGN KEY(recorded_by) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS stripe_checkouts (
 booking_id CHAR(36) PRIMARY KEY,business_id CHAR(36) NOT NULL,account_id VARCHAR(100) NOT NULL,
 session_id VARCHAR(180) NULL UNIQUE,payment_intent VARCHAR(180) NULL UNIQUE,
 amount_cents INT UNSIGNED NOT NULL,currency CHAR(3) NOT NULL DEFAULT 'eur',
 state ENUM('created','paid','expired','refunded') NOT NULL DEFAULT 'created',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(booking_id) REFERENCES bookings(id),FOREIGN KEY(business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS stripe_events (
 id VARCHAR(180) PRIMARY KEY,type VARCHAR(100) NOT NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
