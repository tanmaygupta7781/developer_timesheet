"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
import { DEFAULT_WORKSPACE_NAME } from "@/lib/constants";
import {
  canApproveTimesheets,
  canManageMembers,
  type Role,
} from "@/lib/permissions";

interface AppSidebarProps {
  slug: string;
  weekStart: string;
  /** Display label shown under the logo */
  workspaceName?: string;
  /** Pass real count from DB once PostgreSQL is connected */
  pendingApprovalsCount?: number;
}

const ROLE_PRESETS: Record<
  Role,
  { name: string; initial: string; roles: Role[] }
> = {
  member: { name: "Sara Patel", initial: "S", roles: ["member"] },
  manager: { name: "John Miller", initial: "J", roles: ["member", "manager"] },
  admin: {
    name: "Alex Rivera",
    initial: "A",
    roles: ["member", "manager", "admin"],
  },
};

export function AppSidebar({
  slug,
  weekStart,
  workspaceName = DEFAULT_WORKSPACE_NAME,
  pendingApprovalsCount = 2,
}: AppSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  // TODO: Replace previewRole with real session user & roles after Auth.js setup.
  const [previewRole, setPreviewRole] = React.useState<Role>("admin");
  const currentUser = ROLE_PRESETS[previewRole];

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
    ...(canApproveTimesheets(currentUser.roles)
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

  const adminNav = canManageMembers(currentUser.roles)
    ? [
        {
          href: `/w/${slug}/admin/members`,
          label: "Members",
          icon: Users,
          matchPrefix: `/w/${slug}/admin/members`,
        },
      ]
    : [];

  function renderNavContent(onNavigate?: () => void) {
    return (
      <div className="flex h-full flex-col">
        {/* Brand + Workspace Label */}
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
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Workspace navigation">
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

        {/* Temporary Role Switcher (remove once Auth.js is wired) */}
        <div className="border-t border-sidebar-border px-3 py-2.5">
          <div className="mb-1.5 text-[11px] font-medium text-muted-foreground">
            Role preview (no auth yet)
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-sidebar-border bg-background p-0.5">
            {(["member", "manager", "admin"] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setPreviewRole(role)}
                className={cn(
                  "rounded-md px-1.5 py-1 text-xs font-medium capitalize transition-colors",
                  previewRole === role
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-muted-foreground hover:text-sidebar-foreground"
                )}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        {/* User Footer */}
        <div className="flex items-center gap-2.5 border-t border-sidebar-border p-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-sidebar-border bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
            {currentUser.initial}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-sidebar-foreground">
              {currentUser.name}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-1">
              {currentUser.roles.map((r) => (
                <Badge key={r} variant="outline" className="h-4 px-1.5 text-[10px]">
                  {r}
                </Badge>
              ))}
            </div>
          </div>
          <Link
            href="/sign-in"
            title="Sign out"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <LogOut className="size-4" />
          </Link>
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
