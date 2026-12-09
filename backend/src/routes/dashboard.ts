import { Hono } from "hono";
import { requireAuth } from "../middleware/auth";
import {
  getEmployeeScope,
  canAccessRecord,
} from "../middleware/authorization";
import type { AuthenticatedEmployee } from "../services/auth.service";
import { getRelatedName, rollOverOverdueFollowUps } from "../services/followup.service";

type Bindings = {
  saravana_traders_db: D1Database;
};

type Variables = {
  employee: AuthenticatedEmployee;
};

const dashboard = new Hono<{
  Bindings: Bindings;
  Variables: Variables;
}>();

dashboard.use("*", requireAuth);

dashboard.get("/summary", async (c) => {
  const db = c.env.saravana_traders_db;
  const employee = c.get("employee");
  const scope = await getEmployeeScope(db, employee.id);

  await rollOverOverdueFollowUps(db);

  const [
    leadCounts,
    customerCounts,
    orderCounts,
    followUpCounts,
    paymentCounts,
  ] = await Promise.all([
    db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END) AS new_count,
          SUM(CASE WHEN status = 'Converted' THEN 1 ELSE 0 END) AS converted_count
        FROM leads
      `)
      .first<{
        total: number;
        new_count: number;
        converted_count: number;
      }>(),

    db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN activity_status = 'Active' THEN 1 ELSE 0 END) AS active_count,
          SUM(CASE WHEN activity_status = 'Inactive' THEN 1 ELSE 0 END) AS inactive_count
        FROM customers
      `)
      .first<{
        total: number;
        active_count: number;
        vip_count: number;
      }>(),

    db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          COALESCE(
            SUM(
              CASE
                WHEN status <> 'Cancelled'
                THEN quantity * price
                ELSE 0
              END
            ),
            0
          ) AS total_value,
          SUM(
            CASE
              WHEN status IN ('Draft', 'Confirmed', 'Processing', 'Packed', 'Dispatched')
              THEN 1
              ELSE 0
            END
          ) AS pending_count
        FROM orders
      `)
      .first<{
        total: number;
        total_value: number;
        pending_count: number;
      }>(),

    db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(
            CASE
              WHEN date = ?
               AND status <> 'Completed'
              THEN 1
              ELSE 0
            END
          ) AS today_count,
          SUM(
            CASE
              WHEN status = 'Completed'
              THEN 1
              ELSE 0
            END
          ) AS completed_count
        FROM follow_ups
      `)
      .bind(new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()))
      .first<{
        total: number;
        today_count: number;
        completed_count: number;
      }>(),

    db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN payment_status = 'Pending' THEN 1 ELSE 0 END) AS pending_count,
          SUM(CASE WHEN payment_status = 'Partial' THEN 1 ELSE 0 END) AS partial_count,
          SUM(CASE WHEN payment_status = 'Paid' THEN 1 ELSE 0 END) AS paid_count
        FROM orders
      `)
      .first<{
        total: number;
        pending_count: number;
        partial_count: number;
        paid_count: number;
      }>(),
  ]);

  if (employee.role !== "Admin" && scope !== "FULL") {
    const [
      leads,
      customers,
      orders,
      followUps,
    ] = await Promise.all([
      db
        .prepare(`
          SELECT id
          FROM leads
          WHERE employee_id = ?
        `)
        .bind(employee.id)
        .all<{ id: string }>(),

      db
        .prepare(`
          SELECT id
          FROM customers
          WHERE employee_id = ?
        `)
        .bind(employee.id)
        .all<{ id: string }>(),

      db
        .prepare(`
          SELECT id
          FROM orders
          WHERE employee_id = ?
        `)
        .bind(employee.id)
        .all<{ id: string }>(),

      db
        .prepare(`
          SELECT id
          FROM follow_ups
          WHERE employee_id = ?
        `)
        .bind(employee.id)
        .all<{ id: string }>(),
    ]);

    return c.json({
      success: true,
      data: {
        leads: {
          total: leads.results.length,
        },
        customers: {
          total: customers.results.length,
        },
        orders: {
          total: orders.results.length,
        },
        followUps: {
          total: followUps.results.length,
        },
      },
    });
  }

  const fullSummary = {
    leads: {
      total: Number(leadCounts?.total ?? 0),
      new: Number(leadCounts?.new_count ?? 0),
      converted: Number(leadCounts?.converted_count ?? 0),
    },
    customers: {
      total: Number(customerCounts?.total ?? 0),
      active: Number(customerCounts?.active_count ?? 0),
      inactive: Number(customerCounts?.inactive_count ?? 0),
    },
    orders: {
      total: Number(orderCounts?.total ?? 0),
      totalValue: Number(orderCounts?.total_value ?? 0),
      pending: Number(orderCounts?.pending_count ?? 0),
    },
    followUps: {
      total: Number(followUpCounts?.total ?? 0),
      today: Number(followUpCounts?.today_count ?? 0),
      completed: Number(followUpCounts?.completed_count ?? 0),
    },
    payments: {
      total: Number(paymentCounts?.total ?? 0),
      pending: Number(paymentCounts?.pending_count ?? 0),
      partial: Number(paymentCounts?.partial_count ?? 0),
      paid: Number(paymentCounts?.paid_count ?? 0),
    },
  };

  const data = employee.role === "Admin"
    ? fullSummary
    : employee.role === "Sales Manager"
      ? {
          leads: { total: 0 },
          customers: fullSummary.customers,
          orders: fullSummary.orders,
          followUps: fullSummary.followUps,
          payments: fullSummary.payments,
        }
      : {
          leads: { total: 0 },
          customers: { total: 0 },
          orders: { total: 0 },
          followUps: fullSummary.followUps,
          payments: fullSummary.payments,
        };

  return c.json({ success: true, data });
});

dashboard.get("/follow-ups", async (c) => {
  const db = c.env.saravana_traders_db;
  const employee = c.get("employee");
  const scope = await getEmployeeScope(db, employee.id);

  await rollOverOverdueFollowUps(db);

  const date = c.req.query("date");
  const from = c.req.query("from");
  const to = c.req.query("to");

  let query = `
    SELECT
      id,
      title,
      description,
      date,
      time,
      status,
      priority,
      reminder,
      employee_id,
      related_type,
      related_id
    FROM follow_ups
    WHERE 1 = 1
  `;

  const values: string[] = [];

  if (date) {
    query += ` AND date = ?`;
    values.push(date);
  }

  if (from) {
    query += ` AND date >= ?`;
    values.push(from);
  }

  if (to) {
    query += ` AND date <= ?`;
    values.push(to);
  }

  query += `
    ORDER BY date ASC, time ASC
  `;

  const statement = db.prepare(query);

  const result = await statement.bind(...values).all<{
    id: string;
    title: string;
    description: string;
    date: string;
    time: string;
    status: string;
    priority: string;
    reminder: number;
    employee_id: string;
    related_type: "Lead" | "Customer" | "Order";
    related_id: string;
  }>();

  let rows = result.results;

  if (employee.role !== "Admin" && scope !== "FULL") {
    const visible = [];

    for (const row of rows) {
      if (
        await canAccessRecord(
          db,
          employee,
          "FollowUp",
          row.id,
        )
      ) {
        visible.push(row);
      }
    }

    rows = visible;
  }

  const data = await Promise.all(rows.map(async (row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    date: row.date,
    time: row.time,
    status: row.status,
    priority: row.priority,
    reminder: row.reminder === 1,
    employeeId: row.employee_id,
    relatedType: row.related_type,
    relatedId: row.related_id,
    relatedName: (await getRelatedName(db, row.related_type, row.related_id)) ?? "Unknown",
  })));

  return c.json({ success: true, data });
});

export default dashboard;