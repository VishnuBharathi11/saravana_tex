import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/glass";
import { StatusChip } from "@/components/common/status-chip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { createPaymentDue, createPaymentDueFollowUp, deletePaymentDue, getPaymentDueCustomers, getPaymentDues, updatePaymentDue, updatePaymentDueStatus, type PaymentDueCustomer, type PaymentDueRecord } from "@/api/payments";
import { formatDate, formatDateTime } from "@/lib/date-time";
import { TimePicker } from "@/components/ui/time-picker";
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


function PaymentsPage() {
  const user = useRequireAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"All" | PaymentStatus>("All");

  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<PaymentDueRecord | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [amount, setAmount] = useState("");
  const [promisedPaymentDate, setPromisedPaymentDate] = useState(todayInIndia());
  const [notes, setNotes] = useState("");

  const [followUpPayment, setFollowUpPayment] = useState<PaymentDueRecord | null>(null);
  const [deletePayment, setDeletePayment] = useState<PaymentDueRecord | null>(null);
  const [followUpDate, setFollowUpDate] = useState(todayInIndia());
  const [followUpTime, setFollowUpTime] = useState("10:00");
  const [followUpDescription, setFollowUpDescription] = useState("");

  const paymentDuesQuery = useQuery({
    queryKey: ["payment-dues"],
    queryFn: getPaymentDues,
    enabled: Boolean(user),
  });

  const paymentDueCustomersQuery = useQuery({
    queryKey: ["payment-due-customers"],
    queryFn: getPaymentDueCustomers,
    enabled: Boolean(user && paymentDialogOpen),
  });

  const paymentDues = paymentDuesQuery.data ?? [];
  const customers = paymentDueCustomersQuery.data ?? [];

  useEffect(() => {
    if (!paymentDialogOpen) return;

    if (editingPayment) {
      setCustomerId(editingPayment.customerId);
      setAmount(String(editingPayment.amount));
      setPromisedPaymentDate(editingPayment.promisedPaymentDate);
      setNotes(editingPayment.notes);
      return;
    }

    setCustomerId("");
    setAmount("");
    setPromisedPaymentDate(todayInIndia());
    setNotes("");
  }, [paymentDialogOpen, editingPayment]);

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: PaymentStatus }) =>
      updatePaymentDueStatus(id, status),
    onSuccess: async (updated) => {
      queryClient.setQueryData<PaymentDueRecord[]>(["payment-dues"], (current) =>
        current?.map((item) => item.id === updated.id ? updated : item) ?? current,
      );
      await queryClient.invalidateQueries({ queryKey: ["payment-dues"] });
      toast.success("Payment due for " + updated.customerName + " changed to " + updated.status);
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Unable to update payment due"),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsedAmount = Number(amount);

      if (
        !customerId ||
        !Number.isFinite(parsedAmount) ||
        parsedAmount <= 0 ||
        !promisedPaymentDate
      ) {
        throw new Error("Choose a customer, enter a valid amount, and set the expected payment date");
      }

      if (editingPayment) {
        return updatePaymentDue({
          id: editingPayment.id,
          customerId,
          amount: parsedAmount,
          promisedPaymentDate,
          notes: notes.trim(),
        });
      }

      return createPaymentDue({
        customerId,
        amount: parsedAmount,
        promisedPaymentDate,
        notes: notes.trim(),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["payment-dues"] });
      setPaymentDialogOpen(false);
      setEditingPayment(null);
      toast.success(editingPayment ? "Payment due updated" : "Payment due created");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Unable to save payment due"),
  });

  const deleteMutation = useMutation({
    mutationFn: deletePaymentDue,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["payment-dues"] });
      setDeletePayment(null);
      toast.success("Payment due deleted");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Unable to delete payment due"),
  });

  const followUpMutation = useMutation({
    mutationFn: async () => {
      if (!followUpPayment || !followUpDate || !followUpTime) {
        throw new Error("Choose a follow-up date and time");
      }

      return createPaymentDueFollowUp(followUpPayment.id, {
        date: followUpDate,
        time: followUpTime,
        description: followUpDescription.trim(),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["follow-ups"] });
      setFollowUpPayment(null);
      setFollowUpDescription("");
      toast.success("Payment follow-up created");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Unable to create payment follow-up"),
  });

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();

    const filtered = paymentDues.filter((payment) => {
      const matchesStatus = status === "All" || payment.status === status;
      const matchesSearch =
        !term ||
        (payment.id + " " + payment.customerName + " " + payment.company + " " + payment.notes)
          .toLowerCase()
          .includes(term);

      return matchesStatus && matchesSearch;
    });

    const statusRank: Record<PaymentStatus, number> = {
      Pending: 1,
      Partial: 2,
      Paid: 3,
    };

    return filtered.slice().sort((a, b) => {
      const statusDiff = statusRank[a.status] - statusRank[b.status];
      if (statusDiff !== 0) return statusDiff;
      const dateDiff = a.promisedPaymentDate.localeCompare(b.promisedPaymentDate);
      if (dateDiff !== 0) return dateDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [paymentDues, search, status]);

  const openCreate = () => {
    setEditingPayment(null);
    setPaymentDialogOpen(true);
  };

  const openEdit = (payment: PaymentDueRecord) => {
    setEditingPayment(payment);
    setPaymentDialogOpen(true);
  };

  const openFollowUp = (payment: PaymentDueRecord) => {
    setFollowUpPayment(payment);
    setFollowUpDate(payment.promisedPaymentDate);
    setFollowUpTime("10:00");
    setFollowUpDescription("");
  };

  if (!user) return null;

  return (
    <AppShell>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Payments"
          subtitle="Track customer payment dues and promised payment dates"
          actions={
            <Button className="gap-2 rounded-xl" onClick={openCreate}>
              <Plus className="size-4" /> Add Payment Due
            </Button>
          }
        />

        <div className="glass rounded-2xl p-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customers, company, payment notes..."
              className="h-11 rounded-xl border-0 bg-white/85 pl-10"
            />
          </div>
          <div className="mt-3 flex items-center gap-2 overflow-x-auto">
            {STATUSES.map((option) => (
              <Button
                key={option}
                variant={status === option ? "default" : "outline"}
                size="sm"
                className="shrink-0 rounded-full"
                onClick={() => setStatus(option)}
              >
                {option}
              </Button>
            ))}
          </div>
        </div>

        {paymentDuesQuery.isPending ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
            Loading payment dues...
          </div>
        ) : paymentDuesQuery.isError ? (
          <div className="glass rounded-2xl p-8 text-center">
            <p className="font-semibold">Payment dues could not be loaded</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {paymentDuesQuery.error instanceof Error
                ? paymentDuesQuery.error.message
                : "Please try again."}
            </p>
          </div>
        ) : rows.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
            {paymentDues.length === 0
              ? "No payment dues recorded yet."
              : "No payment dues match the current filters."}
          </div>
        ) : (
          <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((payment) => (
              <article
                key={payment.id}
                className="w-full min-w-0 rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm"
              >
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
                    <span className="font-semibold">₹{payment.amount.toLocaleString("en-IN")}</span>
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
                  <Select
                    value={payment.status}
                    onValueChange={(value) =>
                      statusMutation.mutate({
                        id: payment.id,
                        status: value as PaymentStatus,
                      })
                    }
                  >
                    <SelectTrigger className="h-10 w-full rounded-xl border-0 bg-mint/15">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.filter(
                        (option): option is PaymentStatus => option !== "All",
                      ).map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Button
                    variant="outline"
                    className="gap-2 rounded-xl"
                    onClick={() => openEdit(payment)}
                  >
                    <Pencil className="size-4" /> Edit
                  </Button>
                  <Button
                    className="rounded-xl"
                    onClick={() => openFollowUp(payment)}
                  >
                    Follow-up
                  </Button>
                  <Button
                    variant="outline"
                    className="gap-2 rounded-xl text-destructive"
                    onClick={() => setDeletePayment(payment)}
                  >
                    <Trash2 className="size-4" /> Delete
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        <ConfirmDialog
          open={Boolean(deletePayment)}
          onOpenChange={(open) => {
            if (!open) setDeletePayment(null);
          }}
          title="Delete this payment due?"
          description={
            deletePayment
              ? "The payment due for " + deletePayment.customerName + " will be permanently removed."
              : ""
          }
          confirmLabel={deleteMutation.isPending ? "Deleting..." : "Delete"}
          destructive
          onConfirm={() => {
            if (deletePayment) deleteMutation.mutate(deletePayment.id);
          }}
        />

        <Dialog
          open={paymentDialogOpen}
          onOpenChange={(open) => {
            setPaymentDialogOpen(open);
            if (!open) setEditingPayment(null);
          }}
        >
          <DialogContent className="w-[calc(100vw-32px)] max-w-lg rounded-2xl bg-white">
            <DialogHeader>
              <DialogTitle>{editingPayment ? "Edit payment due" : "Add payment due"}</DialogTitle>
            </DialogHeader>

            <div className="grid gap-3">
              <div className="space-y-1.5">
                <Label>Customer</Label>
                <Select value={customerId} onValueChange={setCustomerId}>
                  <SelectTrigger className="h-10 border-0 bg-white/70">
                    <SelectValue
                      placeholder={
                        paymentDueCustomersQuery.isPending
                          ? "Loading customers..."
                          : "Choose customer"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {customers.map((customer: PaymentDueCustomer) => (
                      <SelectItem key={customer.id} value={customer.id}>
                        {customer.name} · {customer.company}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Amount to collect (₹)</Label>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="h-10 border-0 bg-white/70"
                  placeholder="Enter amount"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Expected payment date</Label>
                <Input
                  type="date"
                  value={promisedPaymentDate}
                  onChange={(event) => setPromisedPaymentDate(event.target.value)}
                  className="h-10 border-0 bg-white/70"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="border-0 bg-white/70"
                  placeholder="Optional payment commitment details"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="ghost"
                onClick={() => setPaymentDialogOpen(false)}
                disabled={saveMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending || paymentDueCustomersQuery.isPending}
              >
                {saveMutation.isPending
                  ? "Saving..."
                  : editingPayment
                    ? "Save changes"
                    : "Save payment due"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={Boolean(followUpPayment)}
          onOpenChange={(open) => {
            if (!open) setFollowUpPayment(null);
          }}
        >
          <DialogContent className="w-[calc(100vw-32px)] max-w-lg rounded-2xl bg-white">
            <DialogHeader>
              <DialogTitle>
                {"Add payment follow-up" + (followUpPayment ? " · " + followUpPayment.customerName : "")}
              </DialogTitle>
            </DialogHeader>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={followUpDate}
                  onChange={(event) => setFollowUpDate(event.target.value)}
                  className="h-10 border-0 bg-white/70"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Time</Label>
                <TimePicker value={followUpTime} onChange={setFollowUpTime} />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description</Label>
                <Textarea
                  rows={3}
                  value={followUpDescription}
                  onChange={(event) => setFollowUpDescription(event.target.value)}
                  className="border-0 bg-white/70"
                  placeholder="Optional payment follow-up details"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="ghost"
                onClick={() => setFollowUpPayment(null)}
                disabled={followUpMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={() => followUpMutation.mutate()}
                disabled={followUpMutation.isPending}
              >
                {followUpMutation.isPending ? "Saving..." : "Save follow-up"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
