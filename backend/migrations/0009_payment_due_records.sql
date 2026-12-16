-- Migration number: 0009
-- Add standalone payment-due records without changing order payment tracking.

CREATE TABLE payment_due_records (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount > 0),
  promised_payment_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Partial', 'Paid')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,

  FOREIGN KEY (customer_id)
    REFERENCES customers(id)
    ON DELETE CASCADE
);

CREATE INDEX idx_payment_due_customer
  ON payment_due_records(customer_id);

CREATE INDEX idx_payment_due_status_date
  ON payment_due_records(status, promised_payment_date);
