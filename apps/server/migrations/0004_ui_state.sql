-- Single-user UI state, such as visit times for "New since your last visit".
CREATE TABLE ui_state (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
