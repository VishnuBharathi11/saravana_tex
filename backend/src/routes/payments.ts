import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/roles";
import type { AuthenticatedEmployee } from "../services/auth.service";

type Bindings = { saravana_traders_db: D1Database };
type Variables = { employee: AuthenticatedEmployee };

const payments = new Hono<{ Bindings: Bindings; Variables: Variables }>();
payments.use("*", requireAuth);
payments.use("*", requireRole("Admin", "Collection Manager"));

const paymentStatusSchema = z.object({
  paymentStatus: z.enum(["Pending", "Partial", "Paid"]),
});

const paymentSelect = [
  "SELECT",
  "  o.id,",
  "  o.invoice_number,",
  "  o.customer_id,",
  "  o.payment_status,",
  "  o.status AS order_status,",
  "  o.created_at,",
  "  o.delivery_date,",
  "  o.employee_id,",
  "  c.name AS customer_name,",
  "  c.company AS customer_company,",
  "  COALESCE(SUM(oi.quantity * oi.price), o.quantity * o.price, 0) AS order_value",
  "FROM orders o",
  "INNER JOIN customers c ON c.id = o.customer_id",
  "LEFT JOIN order_items oi ON oi.order_id = o.id",
].join("\n");

function toPayment(row: any) {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    customerId: row.customer_id,
    customerName: row.customer_name,
    company: row.customer_company,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    createdAt: row.created_at,
    deliveryDate: row.delivery_date,
    employeeId: row.employee_id,
    orderValue: Number(row.order_value ?? 0),
  };
}

payments.get("/", async (c) => {
  const db = c.env.saravana_traders_db;
  const result = await db.prepare(
    paymentSelect + " GROUP BY o.id ORDER BY CASE o.payment_status WHEN 'Pending' THEN 1 WHEN 'Partial' THEN 2 ELSE 3 END, o.created_at DESC"
  ).all();
  return c.json({ success: true, data: result.results.map(toPayment) });
});

payments.patch("/:id", async (c) => {
  const db = c.env.saravana_traders_db;
  const id = c.req.param("id");
  const existing = await db.prepare("SELECT id FROM orders WHERE id = ? LIMIT 1")
    .bind(id).first<{ id: string }>();

  if (!existing) return c.json({ success: false, message: "Order not found" }, 404);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ success: false, message: "Request body must be valid JSON" }, 400);
  }

  const parsed = paymentStatusSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    }, 400);
  }

  await db.prepare("UPDATE orders SET payment_status = ? WHERE id = ?")
    .bind(parsed.data.paymentStatus, id).run();

  const row = await db.prepare(paymentSelect + " WHERE o.id = ? GROUP BY o.id LIMIT 1")
    .bind(id).first();

  return c.json({ success: true, data: row ? toPayment(row) : null });
});

export default payments;
