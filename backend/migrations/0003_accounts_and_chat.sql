-- Who an account is, chosen once and kept: an advertiser who books boards, or an owner who lists them.
ALTER TABLE users ADD COLUMN onboarded BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE users SET onboarded = TRUE;  -- accounts that exist already keep working as they are

-- Chat between an advertiser and the owner of a board they are looking at. One thread per advertiser and board.
CREATE TABLE conversations (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    board_id      TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    advertiser_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    owner_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (board_id, advertiser_id)
);
CREATE INDEX conversations_advertiser ON conversations (advertiser_id, updated_at DESC);
CREATE INDEX conversations_owner ON conversations (owner_id, updated_at DESC);

CREATE TABLE messages (
    id              BIGSERIAL PRIMARY KEY,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body            TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at         TIMESTAMPTZ
);
CREATE INDEX messages_thread ON messages (conversation_id, id);
