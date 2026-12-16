import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleDollarSign, Plus, Search } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/glass";
import { StatusChip } from "@/components/common/status-chip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { createPaymentDue, getPaymentDueCustomers, getPaymentDues, getPayments, updatePaymentDueStatus, updatePaymentStatus, type PaymentDueRecord, type PaymentDueCustomer, type PaymentRecord } from "@/api/payments";
import { formatDate, formatDateTime } from "@/lib/date-time";
import type { PaymentStatus } from "@/types";
import { toast } from "sonner";

export const Route = createFileRoute("/payments/")({
  head: () => ({ meta: [{ title: "Payments · Saravana Traders CRM" }] }),
  component: PaymentsPage,
});

const STATUSES: Array<"All" | PaymentStatus> = ["All", "Pending", "Partial", "Paid"];
const inr = (value: number) => `₹${value.toLocaleString("en-IN")}`;

function todayInIndia() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function PaymentDueCard({
  payment,
  onStatusChange,
}: {
  payment: PaymentDueRecord;
  onStatusChange: (status: PaymentStatus) => void;
}) {
  return (
    <article className="w-full min-w-0 rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{payment.customerName}</p>
          <p className="truncate text-xs text-muted-foreground">{payment.company || "—"}</p>
        </div>
        <StatusChip value={payment.status} />
      </div>

      <div className="mt-4 space-y-2 text-sm">
        <div className="flex min-w-0 justify-between gap-3">
          <span className="text-muted-foreground">Amount to collect</span>
          <span className="font-semibold">{inr(payment.amount)}</span>
        </div>
        <div className="flex min-w-0 justify-between gap-3">
          <span className="text-muted-foreground">Expected payment</span>
          <span className="font-semibold">{formatDate(payment.promisedPaymentDate)}</span>
        </div>
        <div className="flex min-w-0 justify-between gap-3">
          <span className="text-muted-foreground">Created</span>
          <span className="text-right text-xs font-semibold">{formatDateTime(payment.createdAt)}</span>
        </div>
        {payment.notes && (
          <div className="rounded-xl bg-white/60 px-3 py-2 text-xs text-muted-foreground">
            {payment.notes}
          </div>
        )}
      </div>

      <div className="mt-4">
        <Select value={payment.status} onValueChange={(value) => onStatusChange(value as PaymentStatus)}>
          <SelectTrigger className="h-10 w-full rounded-xl border-0 bg-mint/15">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.filter((status): status is PaymentStatus => status !== "All").map((status) => (
              <SelectItem key={status} value={status}>{status}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </article>
  );
}

function PaymentCard({
  payment,
  onStatusChange,
}: {
  payment: PaymentRecord;
  onStatusChange: (status: PaymentStatus) => void;
}) {
  return (
    <article className="w-full min-w-0 rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{payment.id}</p>
          <p className="truncate text-xs text-muted-foreground">{payment.customerName}</p>
        </div>
        <StatusChip value={payment.paymentStatus} />
      </div>

      <div className="mt-4 space-y-2 text-sm">
        <div className="flex min-w-0 justify-between gap-3">
          <span className="text-muted-foreground">Company</span>
          <span className="min-w-0 truncate font-semibold">{payment.company || "—"}</span>
        </div>
        <div className="flex min-w-0 justify-between gap-3">
          <span className="text-muted-foreground">Order value</span>
          <span className="font-semibold">{inr(payment.orderValue)}</span>
        </div>
        <div className="flex min-w-0 justify-between gap-3">
          <span className="text-muted-foreground">Delivery</span>
          <span className="font-semibold">{formatDate(payment.deliveryDate)}</span>
        </div>
        <div className="flex min-w-0 justify-between gap-3">
          <span className="text-muted-foreground">Created</span>
          <span className="text-right text-xs font-semibold">{formatDateTime(payment.createdAt)}</span>
        </div>
      </div>

      <div className="mt-4">
        <Select value={payment.paymentStatus} onValueChange={(value) => onStatusChange(value as PaymentStatus)}>
          <SelectTrigger className="h-10 w-full rounded-xl border-0 bg-mint/15">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.filter((status): status is PaymentStatus => status !== "All").map((status) => (
              <SelectItem key={status} value={status}>{status}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </article>
  );
}

function PaymentsPage() {
  const user = useRequireAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"All" | PaymentStatus>("All");
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [amount, setAmount] = useState("");
  const [promisedPaymentDate, setPromisedPaymentDate] = useState(todayInIndia());
  const [notes, setNotes] = useState("");

  const paymentsQuery = useQuery({
    queryKey: ["payments"],
    queryFn: getPayments,
    enabled: Boolean(user),
  });

  const paymentDuesQuery = useQuery({
    queryKey: ["payment-dues"],
    queryFn: getPaymentDues,
    enabled: Boolean(user),
  });

  const paymentDueCustomersQuery = useQuery({
    queryKey: ["payment-due-customers"],
    queryFn: getPaymentDueCustomers,
    enabled: Boolean(user && addPaymentOpen),
  });

  const mutation = useMutation({
    mutationFn: ({ id, paymentStatus }: { id: string; paymentStatus: PaymentStatus }) =>
      updatePaymentStatus(id, paymentStatus),
    onSuccess: async (updated) => {
      queryClient.setQueryData<PaymentRecord[]>(["payments"], (current) =>
        current?.map((payment) => payment.id === updated.id ? updated : payment) ?? current,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["payments"] }),
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", "summary"] }),
      ]);
      toast.success(`Payment status for ${updated.id} changed to ${updated.paymentStatus}`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Unable to update payment status"),
  });

  const paymentDueStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: PaymentStatus }) =>
      updatePaymentDueStatus(id, status),
    onSuccess: async (updated) => {
      queryClient.setQueryData<PaymentDueRecord[]>(["payment-dues"], (current) =>
        current?.map((item) => item.id === updated.id ? updated : item) ?? current,
      );
      await queryClient.invalidateQueries({ queryKey: ["payment-dues"] });
      toast.success(`Payment due for ${updated.customerName} changed to ${updated.status}`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Unable to update payment due"),
  });

  const createPaymentDueMutation = useMutation({
    mutationFn: createPaymentDue,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["payment-dues"] });
      setCustomerId("");
      setAmount("");
      setPromisedPaymentDate(todayInIndia());
      setNotes("");
      setAddPaymentOpen(false);
      toast.success("Payment due created");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Unable to create payment due"),
  });

  const paymentDues = paymentDuesQuery.data ?? [];
  const paymentDueCustomers = paymentDueCustomersQuery.data ?? [];

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (paymentsQuery.data ?? []).filter((payment) => {
      const matchesStatus = status === "All" || payment.paymentStatus === status;
      const matchesSearch = !term || `${payment.id} ${payment.invoiceNumber} ${payment.customerName} ${payment.company}`.toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [paymentsQuery.data, search, status]);

  if (!user) return null;

  return (
    <AppShell>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Payments"
          subtitle="Track payment status for every order and record customer payment commitments"
          actions={
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex"><CircleDollarSign className="size-4" /> {rows.length} order payments</div>
              <Button className="gap-2 rounded-xl" onClick={() => setAddPaymentOpen(true)}>
                <Plus className="size-4" /> Add Payment Due
              </Button>
            </div>
          }
        />

        <div className="glass rounded-2xl p-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search orders, customers, company..." className="h-11 rounded-xl border-0 bg-white/85 pl-10" />
          </div>
          <div className="mt-3 flex items-center gap-2 overflow-x-auto">
            {STATUSES.map((option) => (
              <Button key={option} variant={status === option ? "default" : "outline"} size="sm" className="shrink-0 rounded-full" onClick={() => setStatus(option)}>
                {option}
              </Button>
            ))}
          </div>
        </div>

        {paymentDuesQuery.isPending ? (
          <div className="glass rounded-2xl p-6 text-sm text-muted-foreground">Loading payment dues...</div>
        ) : paymentDuesQuery.isError ? (
          <div className="glass rounded-2xl p-6 text-sm text-destructive">Payment dues could not be loaded.</div>
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-base font-semibold">Payment dues</p>
                <p className="text-xs text-muted-foreground">Customer commitments recorded outside the order payment status.</p>
              </div>
              <span className="text-xs text-muted-foreground">{paymentDues.length} records</span>
            </div>
            {paymentDues.length === 0 ? (
              <div className="glass rounded-2xl p-6 text-center text-sm text-muted-foreground">
                No payment dues recorded yet.
              </div>
            ) : (
              <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {paymentDues.map((payment) => (
                  <PaymentDueCard
                    key={payment.id}
                    payment={payment}
                    onStatusChange={(nextStatus) => paymentDueStatusMutation.mutate({ id: payment.id, status: nextStatus })}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {paymentsQuery.isPending ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">Loading payments...</div>
        ) : paymentsQuery.isError ? (
          <div className="glass rounded-2xl p-8 text-center">
            <p className="font-semibold">Payments could not be loaded</p>
            <p className="mt-1 text-sm text-muted-foreground">{paymentsQuery.error instanceof Error ? paymentsQuery.error.message : "Please try again."}</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">No payment records found.</div>
        ) : (
          <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((payment) => (
              <PaymentCard
                key={payment.id}
                payment={payment}
                onStatusChange={(paymentStatus) => mutation.mutate({ id: payment.id, paymentStatus })}
              />
            ))}
          </div>
        )}
        <Dialog open={addPaymentOpen} onOpenChange={setAddPaymentOpen}>
          <DialogContent className="w-[calc(100vw-32px)] max-w-lg rounded-2xl bg-white">
            <DialogHeader>
              <DialogTitle>Add payment due</DialogTitle>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="space-y-1.5">
                <Label>Customer</Label>
                <Select value={customerId} onValueChange={setCustomerId}>
                  <SelectTrigger className="h-10 border-0 bg-white/70">
                    <SelectValue placeholder={paymentDueCustomersQuery.isPending ? "Loading customers..." : "Choose customer"} />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {paymentDueCustomers.map((customer) => (
                      <SelectItem key={customer.id} value={customer.id}>
                        {customer.name} · {customer.company}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Amount to collect (₹)</Label>
                <Input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className="h-10 border-0 bg-white/70" placeholder="Enter amount" />
              </div>
              <div className="space-y-1.5">
                <Label>Expected payment date</Label>
                <Input type="date" value={promisedPaymentDate} onChange={(event) => setPromisedPaymentDate(event.target.value)} className="h-10 border-0 bg-white/70" />
                <p className="text-[11px] text-muted-foreground">Use the date the customer said they expect to pay, such as 3 or 5 days from now.</p>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} className="border-0 bg-white/70" placeholder="Optional payment commitment details" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setAddPaymentOpen(false)} disabled={createPaymentDueMutation.isPending}>Cancel</Button>
              <Button
                onClick={() => {
                  const parsedAmount = Number(amount);
                  if (!customerId || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || !promisedPaymentDate) {
                    toast.error("Choose a customer, enter a valid amount, and set the expected payment date");
                    return;
                  }
                  createPaymentDueMutation.mutate({
                    customerId,
                    amount: parsedAmount,
                    promisedPaymentDate,
                    notes: notes.trim(),
                  });
                }}
                disabled={createPaymentDueMutation.isPending || paymentDueCustomersQuery.isPending}
              >
                {createPaymentDueMutation.isPending ? "Saving..." : "Save payment due"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
