CREATE TABLE IF NOT EXISTS business_media (
 id CHAR(36) PRIMARY KEY,business_id CHAR(36) NOT NULL,
 purpose ENUM('logo','cover','staff') NOT NULL,
 width INT UNSIGNED NOT NULL,height INT UNSIGNED NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(business_id) REFERENCES businesses(id) ON DELETE CASCADE,
 INDEX ix_business_media(business_id)
) ENGINE=InnoDB;
