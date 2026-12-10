import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleDollarSign, Search } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/glass";
import { StatusChip } from "@/components/common/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getPayments, updatePaymentStatus, type PaymentRecord } from "@/api/payments";
import { formatDate, formatDateTime } from "@/lib/date-time";
import type { PaymentStatus } from "@/types";
import { toast } from "sonner";

export const Route = createFileRoute("/payments/")({
  head: () => ({ meta: [{ title: "Payments · Saravana Traders CRM" }] }),
  component: PaymentsPage,
});

const STATUSES: Array<"All" | PaymentStatus> = ["All", "Pending", "Partial", "Paid"];
const inr = (value: number) => `₹${value.toLocaleString("en-IN")}`;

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

  const paymentsQuery = useQuery({
    queryKey: ["payments"],
    queryFn: getPayments,
    enabled: Boolean(user),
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
          subtitle="Track payment status for every order"
          actions={<div className="flex items-center gap-2 text-sm text-muted-foreground"><CircleDollarSign className="size-4" /> {rows.length} records</div>}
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
      </div>
    </AppShell>
  );
}
