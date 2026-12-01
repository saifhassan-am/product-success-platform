-- Product Success Platform demo schema (SQLite).

-- Customer accounts. In production this comes from the store / account system,
-- never from the plugin. The plugin only ever sends an account ID.
CREATE TABLE IF NOT EXISTS accounts (
    account_id       TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    email            TEXT NOT NULL,
    plan             TEXT NOT NULL,
    help_consent     INTEGER NOT NULL DEFAULT 0, -- the account holder agreed to "Help me succeed", including contact
    help_consent_at  TEXT,
    created_at       TEXT NOT NULL
);

-- One row per install per consent tier. IDs are random and never shared between
-- tiers, so anonymous history can't be joined to an identity.
CREATE TABLE IF NOT EXISTS installs (
    install_id     TEXT PRIMARY KEY,
    token          TEXT NOT NULL UNIQUE,
    tier           TEXT NOT NULL CHECK (tier IN ('anonymous', 'identified')),
    account_id     TEXT REFERENCES accounts(account_id),
    registered_at  TEXT NOT NULL
);

-- Latest values only. Overwritten in place; no history is kept.
CREATE TABLE IF NOT EXISTS site_profiles (
    install_id         TEXT PRIMARY KEY REFERENCES installs(install_id) ON DELETE CASCADE,
    site_name          TEXT,
    site_url           TEXT,
    php_version        TEXT,
    wp_version         TEXT,
    db_version         TEXT,
    locale             TEXT,
    admin_locale       TEXT, -- dashboard language of the admin who used the product most recently
    multisite          INTEGER,
    environment        TEXT,
    theme              TEXT,
    ttb_active         INTEGER,
    thrive_products    TEXT NOT NULL DEFAULT '{}',
    dashboard_version  TEXT,
    other_plugins      TEXT NOT NULL DEFAULT '[]',
    last_admin_seen_at TEXT,
    consent_version    TEXT,
    updated_at         TEXT NOT NULL
);

-- Raw events, deduplicated by the client-generated event_id.
CREATE TABLE IF NOT EXISTS events (
    event_id     TEXT PRIMARY KEY,
    install_id   TEXT NOT NULL REFERENCES installs(install_id) ON DELETE CASCADE,
    product      TEXT NOT NULL,
    name         TEXT NOT NULL,
    occurred_at  TEXT NOT NULL,
    received_at  TEXT NOT NULL,
    properties   TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_events_install ON events (install_id, product, occurred_at);

-- First-time milestones. The primary key is what makes "first" mean first:
-- retries, reinstalls and duplicates can't create a second row.
CREATE TABLE IF NOT EXISTS milestones (
    install_id   TEXT NOT NULL REFERENCES installs(install_id) ON DELETE CASCADE,
    product      TEXT NOT NULL,
    milestone    TEXT NOT NULL,
    stage        INTEGER NOT NULL,
    occurred_at  TEXT NOT NULL,
    received_at  TEXT NOT NULL,
    source       TEXT NOT NULL CHECK (source IN ('event', 'backfill', 'reconciled')),
    timing_ok    INTEGER NOT NULL, -- 0 when the date is unknown or backfilled; excluded from timing stats
    PRIMARY KEY (install_id, product, milestone)
);

-- Derived state per install and product, maintained by the stage engine.
CREATE TABLE IF NOT EXISTS site_products (
    install_id          TEXT NOT NULL REFERENCES installs(install_id) ON DELETE CASCADE,
    product             TEXT NOT NULL,
    plugin_version      TEXT,
    lifecycle           TEXT NOT NULL DEFAULT 'active' CHECK (lifecycle IN ('active', 'deactivated', 'uninstalled')),
    lifecycle_at        TEXT, -- when lifecycle last changed; older events can't override it
    stage               INTEGER NOT NULL DEFAULT 0,
    stage_reached_at    TEXT,
    stage_timing_ok     INTEGER NOT NULL DEFAULT 1,
    stage_received_at   TEXT,
    activated_at        TEXT,
    last_heartbeat_at   TEXT,
    last_value_at       TEXT,
    value_weeks         TEXT NOT NULL DEFAULT '{}', -- {"2026-W45": 3, ...}, last 8 weeks
    metrics             TEXT NOT NULL DEFAULT '{}', -- latest heartbeat counts
    features            TEXT NOT NULL DEFAULT '{}', -- latest feature catalog counts: {"exit_intent": {"count": 2, "in_use": true}}
    integrations        TEXT NOT NULL DEFAULT '{}', -- latest: {"connected": ["mailchimp"], "used": ["mailchimp"]}
    auto_updates        INTEGER,                    -- WordPress auto-updates turned on for this plugin
    PRIMARY KEY (install_id, product)
);

-- Releases customers can install. Betas never appear here.
CREATE TABLE IF NOT EXISTS releases (
    product      TEXT NOT NULL,
    version      TEXT NOT NULL,
    released_at  TEXT NOT NULL,
    PRIMARY KEY (product, version)
);

-- Weekly totals for trends: how many sites had each value that week, never which
-- sites. Written by a weekly job from the latest records, so no per-site history exists.
CREATE TABLE IF NOT EXISTS weekly_totals (
    week     TEXT NOT NULL,    -- ISO week, e.g. 2026-W46
    product  TEXT NOT NULL,
    metric   TEXT NOT NULL,    -- active | release | consent | switch_* (Activations page)
    value    TEXT NOT NULL DEFAULT '',
    sites    INTEGER NOT NULL,
    PRIMARY KEY (week, product, metric, value)
);

-- Answers to the deactivation question. Anonymous: no install ID, site address,
-- account, IP address or time of day, so an answer can't be matched to a site's
-- deactivation. A skip is a row with no reason, and only opted-in sites send one.
-- Comments are cleaned of emails, links, phone numbers and license keys when they
-- arrive, and deleted after 12 months; the totals stay.
CREATE TABLE IF NOT EXISTS deactivation_answers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    week         TEXT NOT NULL,     -- ISO week the answer arrived
    product      TEXT NOT NULL,
    version      TEXT NOT NULL,     -- release, two numbers
    reason       TEXT,              -- null when the person skipped
    follow_up    TEXT,              -- a name from the fixed list, for clashes and switching
    comment      TEXT,              -- null once removed by a reader
    first_week   INTEGER NOT NULL,  -- within 7 days of activating the product
    opted_in     INTEGER NOT NULL   -- the site shares product data (yes or no)
);

-- Pilot randomization, by account, at the moment an account first enters the day's list.
CREATE TABLE IF NOT EXISTS assignments (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id    TEXT NOT NULL,
    product       TEXT NOT NULL,
    install_id    TEXT,
    from_stage    INTEGER NOT NULL,
    arm           TEXT NOT NULL CHECK (arm IN ('contact', 'holdout')),
    assigned_at   TEXT NOT NULL,
    withdrawn     INTEGER NOT NULL DEFAULT 0,
    UNIQUE (account_id, product)
);

CREATE TABLE IF NOT EXISTS outreach (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id        TEXT NOT NULL,
    install_id        TEXT NOT NULL REFERENCES installs(install_id) ON DELETE CASCADE,
    product           TEXT NOT NULL,
    stage_at_contact  INTEGER NOT NULL,
    channel           TEXT NOT NULL,
    outcome           TEXT NOT NULL,
    note              TEXT,
    author            TEXT NOT NULL,
    created_at        TEXT NOT NULL
);

-- Who looked at or exported personal data, and when.
CREATE TABLE IF NOT EXISTS access_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    actor       TEXT NOT NULL,
    action      TEXT NOT NULL,
    target      TEXT,
    created_at  TEXT NOT NULL
);

-- Withdrawals are counted, but nothing identifying is kept.
CREATE TABLE IF NOT EXISTS withdrawals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    tier        TEXT NOT NULL,
    created_at  TEXT NOT NULL
);

-- Integration volume (iteration 5): everything Leads or Quiz Builder sends to a service
-- (leads, sign-ups, tags, emails sent through it). Counts only, never who.
-- Each site's latest 28-day volume per service, overwritten on every report. No history.
CREATE TABLE IF NOT EXISTS site_volume (
    install_id  TEXT NOT NULL,
    product     TEXT NOT NULL,
    service     TEXT NOT NULL,
    sent_28d    INTEGER NOT NULL,
    sent_12w    INTEGER NOT NULL DEFAULT 0,
    sent_26w    INTEGER NOT NULL DEFAULT 0,
    sent_52w    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (install_id, product, service)
);

-- Weekly totals per service, written by the Wednesday job from each site's latest
-- 7-day report. Never names a site. failing_sites: sites where more than half of what
-- was sent to the service failed. top_kind: the most common kind of failure.
CREATE TABLE IF NOT EXISTS volume_totals (
    week           TEXT NOT NULL,
    product        TEXT NOT NULL,
    service        TEXT NOT NULL,
    sending_sites  INTEGER NOT NULL,
    failing_sites  INTEGER NOT NULL,
    sent           INTEGER NOT NULL,
    failed         INTEGER NOT NULL,
    top_kind       TEXT,
    PRIMARY KEY (week, product, service)
);

-- Date filters (iteration 6). For each feature it has set up (last real visitor activity)
-- and each service it used on a live form, a site reports only the shortest period that
-- holds its last use: 4, 12, 26 or 52 weeks. Never a date. Older or never: no row.
-- Overwritten on every report; no history.
CREATE TABLE IF NOT EXISTS site_last_used (
    install_id  TEXT NOT NULL,
    product     TEXT NOT NULL,
    kind        TEXT NOT NULL,   -- feature | service
    item        TEXT NOT NULL,
    period      INTEGER NOT NULL,
    PRIMARY KEY (install_id, product, kind, item)
);
