-- Apply after delivery-schema.sql. Existing delivery orders start as received.
ALTER TABLE delivery_orders
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'received',
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_status_changed_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_status_reason text,
  DROP CONSTRAINT IF EXISTS delivery_orders_delivery_status_check,
  ADD CONSTRAINT delivery_orders_delivery_status_check
    CHECK (delivery_status IN ('received', 'accepted', 'declined', 'dispatched', 'delivered', 'ready', 'picked_up', 'cancelled'));

CREATE TABLE IF NOT EXISTS catering_orders (
  reference uuid PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE,
  event_date date NOT NULL,
  order_details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  quote jsonb,
  quote_token uuid UNIQUE,
  rejection_reason text,
  staff_notified_at timestamptz,
  acknowledged_at timestamptz,
  decision_notified_at timestamptz
);

CREATE INDEX IF NOT EXISTS catering_orders_event_date ON catering_orders (event_date);

-- Only a verified payment integration may write to this ledger.
CREATE TABLE IF NOT EXISTS catering_payments (
  provider_reference text PRIMARY KEY,
  order_reference uuid NOT NULL REFERENCES catering_orders (reference),
  amount_kobo bigint NOT NULL CHECK (amount_kobo > 0),
  verified_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS catering_payments_order_reference ON catering_payments (order_reference);

ALTER TABLE catering_payments
  ADD COLUMN IF NOT EXISTS staff_notified_at timestamptz;

-- A checkout must register its reference and expected amount before using Monnify.
CREATE TABLE IF NOT EXISTS catering_monnify_attempts (
  payment_reference uuid PRIMARY KEY,
  order_reference uuid NOT NULL REFERENCES catering_orders (reference),
  amount_kobo bigint NOT NULL CHECK (amount_kobo > 0),
  transaction_reference text NOT NULL UNIQUE,
  checkout_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  verified_transaction_reference text UNIQUE
);

CREATE INDEX IF NOT EXISTS catering_monnify_attempts_order_reference
  ON catering_monnify_attempts (order_reference, created_at DESC);
