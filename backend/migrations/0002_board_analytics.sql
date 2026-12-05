-- When a board's audience figures were last worked out from map data, and from what.
CREATE TABLE board_analytics (
    board_id    TEXT PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE,
    analysed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    inputs      JSONB NOT NULL
);
