CREATE TABLE IF NOT EXISTS delivery_orders (
  reference uuid PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE,
  order_details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  staff_notified_at timestamptz
);

CREATE TABLE IF NOT EXISTS delivery_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  paused boolean NOT NULL DEFAULT false,
  sold_out_ids integer[] NOT NULL DEFAULT '{}'
);

INSERT INTO delivery_settings (singleton) VALUES (true) ON CONFLICT DO NOTHING;
