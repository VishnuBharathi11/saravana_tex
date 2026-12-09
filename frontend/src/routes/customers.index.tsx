import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, Mail, Phone, Plus, Search, ShoppingBag, UserRound } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/glass";
import { StatusChip } from "@/components/common/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getCustomers } from "@/api/customers";
import { getEmployees } from "@/api/employees";
import type { Customer } from "@/types";

export const Route = createFileRoute("/customers/")({
  head: () => ({ meta: [{ title: "Customers · Saravana Traders CRM" }] }),
  component: CustomersPage,
});

const inr = (v: number) => "₹" + v.toLocaleString("en-IN");

function Avatar({ name }: { name: string }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-mint to-sky/60 text-xs font-bold text-secondary-foreground">
      {name.split(" ").map((p) => p[0]).join("").slice(0, 2)}
    </span>
  );
}

function CustomerCard({
  customer,
  employeeName,
  onOpen,
}: {
  customer: Customer;
  employeeName: (id: string) => string;
  onOpen: () => void;
}) {
  return (
    <article
      className="w-[320px] min-w-[320px] shrink-0 snap-start cursor-pointer rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm transition-colors hover:bg-white"
      onClick={onOpen}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={customer.name} />
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{customer.name}</p>
            <p className="truncate text-xs text-muted-foreground">{employeeName(customer.employeeId)}</p>
          </div>
        </div>
        <StatusChip value={customer.status} />
      </div>

      <div className="mt-4 space-y-2.5 text-sm">
        <div className="grid grid-cols-[22px_72px_12px_minmax(0,1fr)] items-center gap-1">
          <Building2 className="size-4 text-muted-foreground" />
          <span className="text-muted-foreground">Company</span>
          <span className="text-muted-foreground">:</span>
          <span className="truncate font-semibold">{customer.company || "—"}</span>
        </div>
        <div className="grid grid-cols-[22px_72px_12px_minmax(0,1fr)] items-center gap-1">
          <Phone className="size-4 text-muted-foreground" />
          <span className="text-muted-foreground">Phone</span>
          <span className="text-muted-foreground">:</span>
          <span className="truncate font-semibold">{customer.phone || "—"}</span>
        </div>
        <div className="grid grid-cols-[22px_72px_12px_minmax(0,1fr)] items-center gap-1">
          <Mail className="size-4 text-muted-foreground" />
          <span className="text-muted-foreground">Email</span>
          <span className="text-muted-foreground">:</span>
          <span className="truncate font-semibold">{customer.email || "—"}</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 divide-x divide-border/70 border-t border-border/70 pt-3">
        <div className="px-2 first:pl-0">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShoppingBag className="size-4" />
            <span>Orders</span>
          </div>
          <p className="mt-1 text-sm font-semibold">{customer.totalOrders}</p>
        </div>
        <div className="px-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <UserRound className="size-4" />
            <span>Lifetime value</span>
          </div>
          <p className="mt-1 truncate text-sm font-semibold">{inr(customer.totalValue)}</p>
        </div>
      </div>
    </article>
  );
}

function CustomersPage() {
  const user = useRequireAuth();
  const navigate = useNavigate({ from: Route.fullPath });
  const [customerStatus, setCustomerStatus] = useState("All");
  const [customerEmp, setCustomerEmp] = useState("All");
  const [customerSearch, setCustomerSearch] = useState("");

  const customersQuery = useQuery({
    queryKey: ["customers"],
    queryFn: getCustomers,
    enabled: Boolean(user),
  });
  const employeesQuery = useQuery({
    queryKey: ["employees"],
    queryFn: getEmployees,
    enabled: Boolean(user && user.role === "Admin"),
  });

  if (!user) return null;

  const customers = customersQuery.data ?? [];
  const employees = employeesQuery.data ?? [];
  const employeeName = (id: string) => employees.find((employee) => employee.id === id)?.name ?? "Unassigned";

  const rows = customers.filter((r) =>
    (customerStatus === "All" || r.status === customerStatus) &&
    (customerEmp === "All" || employeeName(r.employeeId) === customerEmp) &&
    (!customerSearch || (r.name + " " + r.company + " " + r.phone + " " + r.email).toLowerCase().includes(customerSearch.toLowerCase()))
  );

  const error = customersQuery.error ?? (user.role === "Admin" ? employeesQuery.error : null);

  return (
    <AppShell>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Customers"
          subtitle={user.role === "Admin" ? "Manage " + customers.length + " customers" : "View customers"}
          actions={
            <Button className="gap-2 rounded-xl" onClick={() => navigate({ to: "/customers/new" })}>
              <Plus className="size-4" /> Add Customer
            </Button>
          }
        />

        <div className="glass rounded-2xl p-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search customers by name, company, phone, email..."
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              className="h-11 rounded-xl border-0 bg-white/85 pl-10"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Select value={customerStatus} onValueChange={setCustomerStatus}>
              <SelectTrigger className="h-9 w-[140px] rounded-full border-0 bg-white/70">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All statuses</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>

            {user.role === "Admin" && (
              <Select value={customerEmp} onValueChange={setCustomerEmp}>
                <SelectTrigger className="h-9 w-[180px] rounded-full border-0 bg-white/70">
                  <SelectValue placeholder="All employees" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All employees</SelectItem>
                  {employees.map((employee) => (
                    <SelectItem key={employee.id} value={employee.name}>{employee.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {customersQuery.isPending || (user.role === "Admin" && employeesQuery.isPending) ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">Loading customers...</div>
        ) : error ? (
          <div className="glass rounded-2xl p-8 text-center">
            <p className="font-semibold">Unable to load customers</p>
            <p className="mt-1 text-sm text-muted-foreground">{error instanceof Error ? error.message : "Please try again."}</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
            {customers.length === 0 ? "No customers found." : "No customers match the current filters."}
          </div>
        ) : (
          <div className="flex max-w-full gap-3 overflow-x-auto pb-3 snap-x snap-mandatory">
            {rows.map((customer) => (
              <CustomerCard
                key={customer.id}
                customer={customer}
                employeeName={employeeName}
                onOpen={() => navigate({ to: "/customers/$id", params: { id: customer.id } })}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
