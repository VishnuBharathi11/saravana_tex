import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/roles";
import type { AuthenticatedEmployee } from "../services/auth.service";

type Bindings = { saravana_traders_db: D1Database };
type Variables = { employee: AuthenticatedEmployee };

const paymentDues = new Hono<{ Bindings: Bindings; Variables: Variables }>();
paymentDues.use("*", requireAuth);
paymentDues.use("*", requireRole("Admin", "Collection Manager"));

const createSchema = z.object({
  customerId: z.string().trim().min(1),
  amount: z.number().positive(),
  promisedPaymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(1000).default(""),
});

const updateStatusSchema = z.object({
  status: z.enum(["Pending", "Partial", "Paid"]),
});

const paymentDueSelect = `
  SELECT
    p.id,
    p.customer_id,
    p.amount,
    p.promised_payment_date,
    p.status,
    p.notes,
    p.created_at,
    c.name AS customer_name,
    c.company AS customer_company
  FROM payment_due_records p
  INNER JOIN customers c ON c.id = p.customer_id
`;

function toPaymentDue(row: any) {
  return {
    id: row.id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    company: row.customer_company,
    amount: Number(row.amount ?? 0),
    promisedPaymentDate: row.promised_payment_date,
    status: row.status,
    notes: row.notes ?? "",
    createdAt: row.created_at,
  };
}

paymentDues.get("/customers", async (c) => {
  const result = await c.env.saravana_traders_db
    .prepare(`
      SELECT id, name, company
      FROM customers
      ORDER BY created_at DESC
    `)
    .all<{ id: string; name: string; company: string }>();

  return c.json({
    success: true,
    data: result.results.map((row) => ({
      id: row.id,
      name: row.name,
      company: row.company,
    })),
  });
});

paymentDues.get("/", async (c) => {
  const result = await c.env.saravana_traders_db
    .prepare(
      paymentDueSelect +
        " ORDER BY CASE p.status WHEN 'Pending' THEN 1 WHEN 'Partial' THEN 2 ELSE 3 END, p.promised_payment_date ASC, p.created_at DESC",
    )
    .all();

  return c.json({
    success: true,
    data: result.results.map(toPaymentDue),
  });
});

paymentDues.post("/", async (c) => {
  let body: unknown;

  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { success: false, message: "Request body must be valid JSON" },
      400,
    );
  }

  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      },
      400,
    );
  }

  const customer = await c.env.saravana_traders_db
    .prepare("SELECT id FROM customers WHERE id = ? LIMIT 1")
    .bind(parsed.data.customerId)
    .first<{ id: string }>();

  if (!customer) {
    return c.json(
      { success: false, message: "Customer not found" },
      404,
    );
  }

  const id = `PD-${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();

  await c.env.saravana_traders_db
    .prepare(`
      INSERT INTO payment_due_records (
        id,
        customer_id,
        amount,
        promised_payment_date,
        status,
        notes,
        created_at
      )
      VALUES (?, ?, ?, ?, 'Pending', ?, ?)
    `)
    .bind(
      id,
      parsed.data.customerId,
      parsed.data.amount,
      parsed.data.promisedPaymentDate,
      parsed.data.notes,
      createdAt,
    )
    .run();

  const row = await c.env.saravana_traders_db
    .prepare(paymentDueSelect + " WHERE p.id = ? LIMIT 1")
    .bind(id)
    .first();

  if (!row) {
    return c.json(
      { success: false, message: "Payment due was created but could not be retrieved" },
      500,
    );
  }

  return c.json(
    {
      success: true,
      data: toPaymentDue(row),
    },
    201,
  );
});

paymentDues.patch("/:id", async (c) => {
  const id = c.req.param("id");

  const existing = await c.env.saravana_traders_db
    .prepare("SELECT id FROM payment_due_records WHERE id = ? LIMIT 1")
    .bind(id)
    .first<{ id: string }>();

  if (!existing) {
    return c.json(
      { success: false, message: "Payment due not found" },
      404,
    );
  }

  let body: unknown;

  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { success: false, message: "Request body must be valid JSON" },
      400,
    );
  }

  const parsed = updateStatusSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      },
      400,
    );
  }

  await c.env.saravana_traders_db
    .prepare("UPDATE payment_due_records SET status = ? WHERE id = ?")
    .bind(parsed.data.status, id)
    .run();

  const row = await c.env.saravana_traders_db
    .prepare(paymentDueSelect + " WHERE p.id = ? LIMIT 1")
    .bind(id)
    .first();

  return c.json({
    success: true,
    data: row ? toPaymentDue(row) : null,
  });
});

export default paymentDues;
