CREATE TABLE IF NOT EXISTS delivery_orders (
  reference uuid PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE,
  order_details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  staff_notified_at timestamptz
);
