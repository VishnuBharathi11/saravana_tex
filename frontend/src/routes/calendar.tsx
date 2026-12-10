import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/glass";
import { StatusChip } from "@/components/common/status-chip";
import { FollowUpFormDialogApi, type FollowUpTarget } from "@/components/common/followup-form-dialog-api";
import { FollowUpDetailDialog } from "@/components/common/followup-detail-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getFollowUps } from "@/api/followups";
import { getEmployees } from "@/api/employees";
import { cn } from "@/lib/utils";
import type { FollowUp } from "@/types";
import { formatDate, formatTime } from "@/lib/date-time";

export const Route = createFileRoute("/calendar")({
  validateSearch: (search): { followUpId?: string } =>
    typeof search["followUpId"] === "string" ? { followUpId: search["followUpId"] } : {},
  head: () => ({ meta: [{ title: "Calendar · Saravana Traders CRM" }, { name: "description", content: "Daily, weekly and monthly follow-up scheduling." }] }),
  component: CalendarPage,
});
const EVENT_COLORS: Record<string, string> = { Pending: "bg-sunbeam/35 text-[oklch(0.42_0.09_60)] border-sunbeam/60", Completed: "bg-mint/60 text-[oklch(0.36_0.07_170)] border-primary/40", Important: "bg-blush/30 text-[oklch(0.42_0.1_350)] border-blush/60", Meeting: "bg-lilac/25 text-[oklch(0.42_0.1_300)] border-lilac/55", Order: "bg-teal/25 text-[oklch(0.38_0.08_200)] border-teal/55", Reminder: "bg-sky/25 text-[oklch(0.4_0.09_245)] border-sky/55", Missed: "bg-coral/15 text-coral border-coral/40" };
type View = "Daily" | "Weekly" | "Monthly" | "Today";

function CalendarPage() {
  const user = useRequireAuth();
  const navigate = useNavigate();
  const { followUpId } = useSearch({ from: "/calendar" });
  const [view, setView] = useState<View>("Monthly");
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const today = parseISO(todayKey);
  const [cursor, setCursor] = useState(today);
  const [selectedDay, setSelectedDay] = useState(today);
  const [detail, setDetail] = useState<FollowUp | null>(null);
  const [mobileTab, setMobileTab] = useState<"Upcoming" | "Pending">("Upcoming");
  const [open, setOpen] = useState(false);
  const [followUpTarget, setFollowUpTarget] = useState<FollowUpTarget | undefined>();

  const followUpsQuery = useQuery({ queryKey: ["follow-ups"], queryFn: getFollowUps, enabled: Boolean(user) });
  const employeesQuery = useQuery({ queryKey: ["employees"], queryFn: getEmployees, enabled: Boolean(user && user.role === "Admin") });
  const events = (followUpsQuery.data ?? []).filter((followUp) => followUp.employeeId === user?.id);
  const employees = employeesQuery.data ?? [];
  const employeeName = (id: string) => id === user?.id ? user.name : employees.find((e) => e.id === id)?.name ?? "Unassigned";

  const eventsOn = (d: Date) => events.filter((f) => isSameDay(parseISO(f.date), d));
  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    const out: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [cursor]);
  const weekDays = useMemo(() => {
    const start = startOfWeek(selectedDay, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selectedDay]);
  const missed = events
    .filter((f) => f.date === todayKey && f.status === "Pending")
    .sort((a, b) => a.time.localeCompare(b.time));
  const upcoming = events
    .filter((f) => f.date > todayKey && f.status === "Pending")
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));

  useEffect(() => {
    if (!followUpId || !events.length) return;
    const followUp = events.find((event) => event.id === followUpId);
    if (followUp) setDetail(followUp);
    navigate({ to: "/calendar", search: {}, replace: true });
  }, [events, followUpId, navigate]);

  if (!user) return null;
  if (followUpsQuery.isPending || (user.role === "Admin" && employeesQuery.isPending)) return <AppShell plain><div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">Loading calendar...</div></AppShell>;
  if (followUpsQuery.isError || (user.role === "Admin" && employeesQuery.isError)) return <AppShell plain><div className="glass rounded-2xl p-8 text-center"><p className="font-medium">Unable to load calendar data</p><p className="mt-1 text-sm text-muted-foreground">{(followUpsQuery.error ?? employeesQuery.error) instanceof Error ? (followUpsQuery.error ?? employeesQuery.error)?.message : "Please try again."}</p></div></AppShell>;

  return <AppShell plain><div className="min-w-0 space-y-4">
    <PageHeader title="Calendar" subtitle="Follow-ups, meetings and reminders across your pipeline" actions={user.role !== "Collection Manager" ? <Button className="gap-2 rounded-xl" onClick={() => { setFollowUpTarget(undefined); setOpen(true); }}><Plus className="size-4" /> Add Follow-up</Button> : undefined} />
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-border bg-white p-3 shadow-sm sm:p-4">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center justify-between gap-1 sm:justify-start sm:gap-2"><Button variant="ghost" size="icon" onClick={() => setCursor(subMonths(cursor, 1))}><ChevronLeft className="size-4" /></Button><p className="min-w-0 truncate px-1 font-display text-base font-bold sm:text-lg">{format(cursor, "MMMM yyyy")}</p><Button variant="ghost" size="icon" onClick={() => setCursor(addMonths(cursor, 1))}><ChevronRight className="size-4" /></Button></div><Tabs value={view} onValueChange={(v) => setView(v as View)} className="w-full sm:w-auto"><TabsList className="grid h-9 w-full grid-cols-4 rounded-xl sm:inline-flex sm:w-auto">{(["Daily", "Weekly", "Monthly", "Today"] as View[]).map((v) => <TabsTrigger key={v} value={v} className="min-w-0 rounded-lg px-2 text-[11px] sm:px-3 sm:text-xs">{v}</TabsTrigger>)}</TabsList></Tabs></div>
        {view === "Monthly" && <div className="mt-4 grid grid-cols-7 gap-1">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <p key={d} className="pb-1 text-center text-[11px] font-semibold text-muted-foreground">{d}</p>)}{monthDays.map((d) => { const dayEvents = eventsOn(d); return <div key={d.toISOString()} role="button" tabIndex={0} onClick={() => setSelectedDay(d)} onKeyDown={(e) => e.key === "Enter" && setSelectedDay(d)} className={cn("min-w-0 min-h-[78px] cursor-pointer overflow-hidden sm:min-h-[92px] rounded-xl border border-border/70 p-1.5 text-left transition-colors hover:bg-mint/20", !isSameMonth(d, cursor) && "opacity-45", isSameDay(d, today) && "border-primary/60 bg-mint/25", isSameDay(d, selectedDay) && "ring-2 ring-primary/40")}><span className="text-xs font-semibold">{format(d, "d")}</span><div className="mt-1 space-y-1">{dayEvents.slice(0, 2).map((f) => <EventChip key={f.id} f={f} onClick={() => setDetail(f)} isOwn={f.employeeId === user.id} />)}{dayEvents.length > 2 && <button type="button" className="block text-[10px] font-semibold text-primary hover:underline" onClick={(event) => { event.stopPropagation(); setSelectedDay(d); setView("Daily"); }}>+{dayEvents.length - 2} more</button>}</div></div>; })}</div>}
        {view === "Weekly" && <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-7">{weekDays.map((d) => <div key={d.toISOString()} className="rounded-xl border border-border/70 p-2"><p className="text-xs font-semibold">{format(d, "EEE d")}</p><div className="mt-1.5 space-y-1">{eventsOn(d).map((f) => <EventChip key={f.id} f={f} onClick={() => setDetail(f)} isOwn={f.employeeId === user.id} />)}</div></div>)}</div>}
        {(view === "Daily" || view === "Today") && <div className="mt-4 space-y-2"><p className="text-sm font-semibold">{format(view === "Today" ? today : selectedDay, "EEEE, d MMMM yyyy")}</p>{eventsOn(view === "Today" ? today : selectedDay).map((f) => <button key={f.id} onClick={() => setDetail(f)} className={cn("grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-xl border px-3 py-2.5 text-left", EVENT_COLORS[f.status])}><span className="min-w-0"><span className="block truncate text-sm font-semibold">{f.employeeId === user.id && "★ "}{f.title}</span><span className="block break-words text-xs opacity-80">{formatTime(f.time)} · {f.relatedName} · {employeeName(f.employeeId)}</span></span><StatusChip value={f.priority} /></button>)}{eventsOn(view === "Today" ? today : selectedDay).length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing scheduled for this day.</p>}</div>}
      </div>
      <div className="min-w-0 space-y-4">
        <div className="hidden rounded-2xl border border-border bg-white p-3 shadow-sm md:block"><p className="text-sm font-semibold">{format(cursor, "MMM yyyy")}</p><div className="mt-2 grid grid-cols-7 gap-1 text-center">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="text-[10px] text-muted-foreground">{d}</span>)}{monthDays.map((d) => <button key={d.toISOString()} onClick={() => setSelectedDay(d)} className={cn("relative rounded-md py-1 text-xs hover:bg-mint/30", !isSameMonth(d, cursor) && "text-muted-foreground/50", isSameDay(d, selectedDay) && "bg-primary font-semibold text-primary-foreground")}>{format(d, "d")}{eventsOn(d).length > 0 && !isSameDay(d, selectedDay) && <span className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-teal" />}</button>)}</div></div>
        <div className="md:hidden"><div className="mb-1 flex items-center gap-1 rounded-full bg-white/55 p-1 glass-soft"><button onClick={() => setMobileTab("Upcoming")} className={cn("flex-1 rounded-full px-3 py-1.5 text-xs font-semibold", mobileTab === "Upcoming" ? "bg-mint/40 text-teal" : "text-muted-foreground")}>Upcoming</button><button onClick={() => setMobileTab("Pending")} className={cn("flex-1 rounded-full px-3 py-1.5 text-xs font-semibold", mobileTab === "Pending" ? "bg-mint/40 text-teal" : "text-muted-foreground")}>Pending</button></div></div>
        <div className={cn("min-w-0 max-w-full overflow-hidden rounded-2xl border border-border bg-white p-3 shadow-sm", mobileTab === "Upcoming" ? "block" : "hidden md:block")}><p className="text-sm font-semibold">Upcoming follow-ups</p><div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">{upcoming.map((f) => <button key={f.id} onClick={() => setDetail(f)} className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted"><span className="min-w-0 max-w-full overflow-hidden"><span className="block truncate text-xs font-medium">{f.employeeId === user.id && "★ "}{f.title}</span><span className="block truncate text-[11px] text-muted-foreground">{formatDate(f.date)} · {f.relatedName}</span></span><StatusChip value={f.status} /></button>)}</div></div>
        <div className={cn("min-w-0 max-w-full overflow-hidden rounded-2xl border border-coral/40 bg-coral/8 p-3", mobileTab === "Pending" ? "block" : "hidden md:block")}><p className="flex items-center gap-2 text-sm font-semibold text-coral"><AlertTriangle className="size-4" /> Pending follow-ups</p><p className="mt-1 text-[11px] text-muted-foreground">Pending follow-ups scheduled today.</p><div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">{missed.map((f) => <button key={f.id} onClick={() => setDetail(f)} className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-left hover:bg-mint/25"><span className="min-w-0"><span className="block truncate text-xs font-medium">{f.employeeId === user.id && "★ "}{f.title}</span><span className="block truncate text-[11px] text-muted-foreground">scheduled {formatDate(f.date)} · {f.relatedName}</span></span><StatusChip value={f.priority} /></button>)}</div></div>
      </div>
    </div>
    <FollowUpDetailDialog detail={detail} onClose={() => setDetail(null)} onAddFollowUp={(followUp) => { setFollowUpTarget({ id: followUp.relatedId, name: followUp.relatedName, type: followUp.relatedType }); setDetail(null); setOpen(true); }} />
    <FollowUpFormDialogApi open={open} target={followUpTarget} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) setFollowUpTarget(undefined); }} />
  </div></AppShell>;
}
function EventChip({ f, onClick, isOwn }: { f: FollowUp; onClick: () => void; isOwn?: boolean }) { return <button onClick={(e) => { e.stopPropagation(); onClick(); }} className={cn("block min-w-0 w-full overflow-hidden truncate rounded-md border px-1.5 py-1 text-left text-[11px] font-medium transition-transform hover:-translate-y-0.5", EVENT_COLORS[f.status])}>{isOwn && "★ "}{formatTime(f.time)} {f.title}</button>; }
