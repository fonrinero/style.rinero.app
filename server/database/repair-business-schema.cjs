'use strict';

// Add only missing columns; do not replace tables or existing values.
const columns = {
  businesses: {
    description: 'TEXT NULL',
    accepts_children: 'BOOLEAN NOT NULL DEFAULT FALSE',
    minimum_child_age: 'TINYINT UNSIGNED NULL',
    cancellation_hours: 'SMALLINT UNSIGNED NOT NULL DEFAULT 4',
    payment_mode: "ENUM('full','deposit','onsite') NOT NULL DEFAULT 'onsite'",
    deposit_amount_cents: 'INT UNSIGNED NULL',
    logo_url: 'VARCHAR(500) NULL',
    cover_photo_url: 'VARCHAR(500) NULL',
    stripe_connected_account: 'VARCHAR(100) NULL'
  },
  locations: {
    eircode: 'VARCHAR(8) NULL',
    country_code: "CHAR(2) NOT NULL DEFAULT 'IE'",
    timezone: "VARCHAR(64) NOT NULL DEFAULT 'Europe/Dublin'",
    latitude: 'DECIMAL(10,7) NULL',
    longitude: 'DECIMAL(10,7) NULL',
    phone: 'VARCHAR(32) NULL',
    photo_url: 'VARCHAR(500) NULL',
    active: 'BOOLEAN NOT NULL DEFAULT TRUE'
  },
  professionals: {
    user_id: 'CHAR(36) NULL',
    bio: 'TEXT NULL',
    photo_url: 'VARCHAR(500) NULL',
    active: 'BOOLEAN NOT NULL DEFAULT TRUE'
  },
  services: {
    description: 'TEXT NULL',
    children_allowed: 'BOOLEAN NOT NULL DEFAULT FALSE',
    allow_men: 'BOOLEAN NULL',
    allow_women: 'BOOLEAN NULL',
    active: 'BOOLEAN NOT NULL DEFAULT TRUE'
  },
  availability_rules: {
    break_start: 'TIME NULL',
    break_end: 'TIME NULL',
    active: 'BOOLEAN NOT NULL DEFAULT TRUE'
  },
  schedule_exceptions: {
    note: 'VARCHAR(200) NULL'
  },
  business_listings: {
    contact_phone: 'VARCHAR(32) NULL',
    contact_url: 'VARCHAR(500) NULL',
    published: 'BOOLEAN NOT NULL DEFAULT FALSE',
    expires_at: 'DATETIME NULL'
  },
  bookings: {
    completed_at: 'DATETIME NULL'
  }
};
async function repairBusinessSchema(connection) {
  const added = [];
  for (const [table, definitions] of Object.entries(columns)) {
    const [rows] = await connection.query('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?', [table]);
    if (!rows.length) throw new Error(`Required table ${table} is missing; stop and inspect the database.`);
    const existing = new Set(rows.map(r => r.COLUMN_NAME));
    for (const [name, type] of Object.entries(definitions)) if (!existing.has(name)) {
      await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${name}\` ${type}`);
      added.push(`${table}.${name}`);
    }
  }
  await connection.query("UPDATE services SET allow_men=IF(audience IN ('men','all'),1,0) WHERE allow_men IS NULL");
  await connection.query("UPDATE services SET allow_women=IF(audience IN ('women','all'),1,0) WHERE allow_women IS NULL");
  return added;
}
module.exports = {
  repairBusinessSchema,
  columns
};
