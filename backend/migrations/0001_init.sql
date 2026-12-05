-- adsonly backend, initial schema. Money is whole paise (BIGINT). Clock values are epoch milliseconds (BIGINT).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$ LANGUAGE plpgsql;

-- Accounts. Sign-in, passwords, Google login and email verification live in Keycloak; this row is the local profile.
CREATE TABLE users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    keycloak_id    UUID NOT NULL UNIQUE,
    email          TEXT NOT NULL,
    role           TEXT NOT NULL DEFAULT 'advertiser' CHECK (role IN ('advertiser', 'owner', 'admin')),
    first_name     TEXT NOT NULL DEFAULT '',
    last_name      TEXT NOT NULL DEFAULT '',
    company_name   TEXT,
    phone          TEXT,
    avatar_url     TEXT,
    bio            TEXT,
    website        TEXT,
    is_verified    BOOLEAN NOT NULL DEFAULT FALSE,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX users_email_lower ON users (lower(email));
-- One account per verified phone number.
CREATE UNIQUE INDEX users_verified_phone ON users (phone) WHERE phone IS NOT NULL AND phone_verified;
CREATE TRIGGER users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Listings. `data` is the whole board document; the columns beside it are for filtering and sorting.
CREATE TABLE boards (
    id          TEXT PRIMARY KEY,
    owner_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    owner_ref   TEXT,                       -- seed owner key, until an owner account is linked
    status      TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'LIVE', 'PAUSED', 'REJECTED')),
    name        TEXT NOT NULL,
    format      TEXT NOT NULL,
    lit         TEXT NOT NULL,
    locality    TEXT NOT NULL,
    city        TEXT NOT NULL,
    lat         DOUBLE PRECISION NOT NULL,
    lng         DOUBLE PRECISION NOT NULL,
    certainty   TEXT NOT NULL,
    rent30      BIGINT NOT NULL,
    data        JSONB NOT NULL,
    review_note TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX boards_status ON boards (status);
CREATE INDEX boards_owner ON boards (owner_id);
CREATE INDEX boards_locality ON boards (locality);
CREATE INDEX boards_geo ON boards (lat, lng);
CREATE INDEX boards_name_trgm ON boards USING gin (name gin_trgm_ops);
CREATE TRIGGER boards_updated BEFORE UPDATE ON boards FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Days a board is off the market other than for bookings: the seed's booked ranges and an owner's own blocks.
CREATE TABLE board_blocks (
    id         BIGSERIAL PRIMARY KEY,
    board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date   DATE NOT NULL,               -- exclusive
    kind       TEXT NOT NULL CHECK (kind IN ('BOOKED', 'HELD')),
    source     TEXT NOT NULL CHECK (source IN ('SEED', 'OWNER')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_date > start_date)
);
CREATE INDEX board_blocks_board ON board_blocks (board_id, start_date);

CREATE TABLE board_photos (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    object_key TEXT NOT NULL,
    taken_on   DATE NOT NULL,
    is_cover   BOOLEAN NOT NULL DEFAULT FALSE,
    position   INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX board_photos_board ON board_photos (board_id, position);
CREATE UNIQUE INDEX board_photos_one_cover ON board_photos (board_id) WHERE is_cover;

CREATE TABLE design_packages (
    id       TEXT PRIMARY KEY,
    name     TEXT NOT NULL,
    detail   TEXT NOT NULL,
    price    BIGINT NOT NULL,
    provider TEXT NOT NULL,
    active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE saved_boards (
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, board_id)
);

-- A campaign is one advertiser's request across one or more boards. Its placements carry the state machine.
CREATE TABLE campaigns (
    id            TEXT PRIMARY KEY,
    advertiser_id UUID NOT NULL REFERENCES users(id),
    name          TEXT NOT NULL,
    multi         BOOLEAN NOT NULL DEFAULT FALSE,
    payment       JSONB NOT NULL,
    status        TEXT NOT NULL,
    next_due_at   BIGINT,                   -- when the worker must look at it next (epoch ms)
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX campaigns_advertiser ON campaigns (advertiser_id, created_at DESC);
CREATE INDEX campaigns_due ON campaigns (next_due_at) WHERE next_due_at IS NOT NULL;
CREATE TRIGGER campaigns_updated BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE placements (
    id          TEXT PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    board_id    TEXT NOT NULL REFERENCES boards(id),
    owner_id    UUID REFERENCES users(id),  -- the board's owner when the placement was made
    state       TEXT NOT NULL,
    start_date  DATE NOT NULL,
    end_date    DATE NOT NULL,              -- exclusive
    position    INT NOT NULL DEFAULT 0,
    data        JSONB NOT NULL
);
CREATE INDEX placements_campaign ON placements (campaign_id, position);
CREATE INDEX placements_board_dates ON placements (board_id, start_date, end_date);
CREATE INDEX placements_owner_state ON placements (owner_id, state);

CREATE TABLE audit_events (
    id          BIGSERIAL PRIMARY KEY,
    at          TIMESTAMPTZ NOT NULL,
    campaign_id TEXT,
    actor       TEXT NOT NULL,
    entity      TEXT NOT NULL,
    action      TEXT NOT NULL,
    meta        JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX audit_campaign ON audit_events (campaign_id, id);

CREATE TABLE notifications (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    data       JSONB NOT NULL DEFAULT '{}',
    is_read    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX notifications_user ON notifications (user_id, is_read, created_at DESC);

-- Work to do outside the database once a change has committed: messages, card holds, refunds, payouts.
CREATE TABLE outbox (
    id          BIGSERIAL PRIMARY KEY,
    kind        TEXT NOT NULL,
    payload     JSONB NOT NULL,
    attempts    INT NOT NULL DEFAULT 0,
    run_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    done_at     TIMESTAMPTZ,
    last_error  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX outbox_pending ON outbox (run_at) WHERE done_at IS NULL;

-- What is owed to owners and service providers. A row is queued when a half of the rent (or a service) is released.
CREATE TABLE payout_ledger (
    id           BIGSERIAL PRIMARY KEY,
    placement_id TEXT NOT NULL,
    campaign_id  TEXT NOT NULL,
    recipient    TEXT NOT NULL,
    label        TEXT NOT NULL,
    amount       BIGINT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'PAID', 'FAILED')),
    paid_ref     TEXT,
    released_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at      TIMESTAMPTZ,
    UNIQUE (placement_id, label)
);

-- Ratings after a finished run (adsonly feature).
CREATE TABLE reviews (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    placement_id TEXT NOT NULL UNIQUE,
    board_id     TEXT NOT NULL REFERENCES boards(id),
    reviewer_id  UUID NOT NULL REFERENCES users(id),
    rating       INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment      TEXT,
    owner_reply  TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX reviews_board ON reviews (board_id, created_at DESC);

CREATE TABLE analytics_events (
    id         BIGSERIAL PRIMARY KEY,
    board_id   TEXT REFERENCES boards(id) ON DELETE CASCADE,
    user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    properties JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX analytics_board ON analytics_events (board_id, event_type, created_at);
