-- Migration number: 0008
-- Add application user types without rebuilding the existing employees table.

ALTER TABLE employees
ADD COLUMN user_type TEXT NOT NULL DEFAULT 'Sales Manager'
CHECK (user_type IN ('Admin', 'Sales Manager', 'Collection Manager'));

UPDATE employees
SET user_type = CASE
  WHEN role = 'Admin' THEN 'Admin'
  ELSE 'Sales Manager'
END;

CREATE INDEX idx_employees_user_type
  ON employees(user_type);
