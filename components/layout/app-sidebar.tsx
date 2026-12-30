"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  FolderKanban,
  LogOut,
  Menu,
  Timer,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { apiJson } from "@/lib/api-client";
import { formatElapsedHMS } from "@/components/approvals/types";
import {
  canApproveTimesheets,
  canManageMembers,
  type Role,
} from "@/lib/permissions";

interface AppSidebarProps {
  slug: string;
  workspaceName: string;
  weekStart: string;
  userName: string;
  userEmail: string;
  roles: Role[];
  pendingApprovalsCount?: number;
  initialActiveTimer: { startedAt: string; serverNow: string } | null;
}

export function AppSidebar({
  slug,
  workspaceName,
  weekStart,
  userName,
  userEmail,
  roles,
  pendingApprovalsCount = 0,
  initialActiveTimer,
}: AppSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [activeTimer, setActiveTimer] = React.useState(initialActiveTimer);
  const [serverOffset, setServerOffset] = React.useState(
    () => initialActiveTimer
      ? Date.parse(initialActiveTimer.serverNow) - Date.now()
      : 0
  );
  const [now, setNow] = React.useState(0);
  const lastTimerError = React.useRef("");

  const initial = (userName || userEmail || "?").trim().charAt(0).toUpperCase();

  React.useEffect(() => {
    let mounted = true;
    const refreshTimer = async () => {
      try {
        const result = await apiJson<{
          timer: { startedAt: string } | null;
          serverNow: string;
        }>(`/api/me/timer?slug=${encodeURIComponent(slug)}`);
        if (!mounted) return;
        setActiveTimer(
          result.timer
            ? { startedAt: result.timer.startedAt, serverNow: result.serverNow }
            : null
        );
        setServerOffset(Date.parse(result.serverNow) - Date.now());
        lastTimerError.current = "";
      } catch (cause) {
        if (!mounted) return;
        const message = cause instanceof Error
          ? cause.message
          : "Could not refresh running timer status.";
        if (lastTimerError.current !== message) toast.error(message);
        lastTimerError.current = message;
      }
    };

    void refreshTimer();
    const interval = window.setInterval(() => void refreshTimer(), 15000);
    window.addEventListener("focus", refreshTimer);
    window.addEventListener("workspace-timer-changed", refreshTimer);
    return () => {
      mounted = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshTimer);
      window.removeEventListener("workspace-timer-changed", refreshTimer);
    };
  }, [pathname, slug]);

  React.useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const elapsedSeconds = activeTimer
    ? Math.max(
        0,
        Math.floor(
          (now + serverOffset - Date.parse(activeTimer.startedAt)) / 1000
        )
      )
    : null;

  const mainNav = [
    {
      href: `/w/${slug}/timer`,
      label: "Timer",
      icon: Timer,
      matchPrefix: `/w/${slug}/timer`,
    },
    {
      href: `/w/${slug}/timesheet/${weekStart}`,
      label: "My Week",
      icon: CalendarDays,
      matchPrefix: `/w/${slug}/timesheet`,
    },
    ...(canApproveTimesheets(roles)
      ? [
          {
            href: `/w/${slug}/approvals`,
            label: "Approvals",
            icon: CheckCircle2,
            matchPrefix: `/w/${slug}/approvals`,
            badge: pendingApprovalsCount,
          },
        ]
      : []),
    {
      href: `/w/${slug}/reports`,
      label: "Reports",
      icon: BarChart3,
      matchPrefix: `/w/${slug}/reports`,
    },
    {
      href: `/w/${slug}/projects`,
      label: "Projects",
      icon: FolderKanban,
      matchPrefix: `/w/${slug}/projects`,
    },
  ];

  const adminNav = canManageMembers(roles)
    ? [
        {
          href: `/w/${slug}/admin/members`,
          label: "Members",
          icon: Users,
          matchPrefix: `/w/${slug}/admin/members`,
        },
      ]
    : [];

  const handleSignOut = () => {
    void signOut({ callbackUrl: "/sign-in" });
  };

  const renderNavContent = (onNavigate?: () => void) => {
    return (
      <div className="flex h-full flex-col">
        {/* Brand + Workspace */}
        <div className="border-b border-sidebar-border px-4 py-4">
          <Link
            href={`/w/${slug}/timer`}
            onClick={onNavigate}
            className="flex items-center gap-2 font-semibold text-sm tracking-tight text-sidebar-foreground"
          >
            <span className="flex size-7 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <Clock className="size-4" />
            </span>
            <span>TimeTrack</span>
          </Link>
          <div className="mt-2.5 flex items-center gap-1.5 rounded-md border border-sidebar-border bg-background px-2.5 py-1 text-xs text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-500" />
            <span className="truncate">{workspaceName}</span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav
          className="flex-1 space-y-1 overflow-y-auto p-3"
          aria-label="Workspace navigation"
        >
          {mainNav.map((item) => {
            const Icon = item.icon;
            const isActive = pathname.startsWith(item.matchPrefix);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <Badge variant="default" className="h-5 min-w-5 px-1.5">
                    {item.badge}
                  </Badge>
                )}
                {item.label === "Timer" && elapsedSeconds !== null && (
                  <Badge
                    variant="secondary"
                    className="h-5 px-1.5 font-mono text-[10px] tabular-nums"
                    aria-label={`Timer running for ${formatElapsedHMS(elapsedSeconds)}`}
                  >
                    {formatElapsedHMS(elapsedSeconds)}
                  </Badge>
                )}
              </Link>
            );
          })}

          {adminNav.length > 0 && (
            <div className="pt-4">
              <div className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Admin
              </div>
              <div className="space-y-1">
                {adminNav.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname.startsWith(item.matchPrefix);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                        isActive
                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                          : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                      )}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* Signed-in User Footer */}
        <div className="flex items-center gap-2.5 border-t border-sidebar-border p-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-sidebar-border bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-sidebar-foreground">
              {userName}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-1">
              {roles.map((r) => (
                <Badge key={r} variant="outline" className="h-4 px-1.5 text-[10px]">
                  {r}
                </Badge>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sidebar-border bg-sidebar px-4 py-3 md:hidden">
        <Link
          href={`/w/${slug}/timer`}
          className="flex items-center gap-2 font-semibold text-sm text-sidebar-foreground"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Clock className="size-4" />
          </span>
          <span>TimeTrack</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="rounded-md border border-sidebar-border p-1.5 text-sidebar-foreground hover:bg-sidebar-accent"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {/* Mobile Slide-In Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-64 flex-col border-r border-sidebar-border bg-sidebar">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3.5 rounded-md p-1 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <X className="size-5" />
            </button>
            {renderNavContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r md:border-sidebar-border md:bg-sidebar">
        {renderNavContent()}
      </aside>
    </>
  );
}
