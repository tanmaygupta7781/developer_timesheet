"use client";

import * as React from "react";
import { toast } from "sonner";
import { KeyRound, Pencil, Plus, UserCheck, UserX } from "lucide-react";
import { apiJson } from "@/lib/api-client";
import type { DayOverrideRow, HolidayDTO } from "@/lib/types/holidays";
import type { MemberRow } from "@/lib/types/members";
import { HolidaysTab } from "@/components/members/holidays-tab";
import { MemberFormDialog } from "@/components/members/member-form-dialog";
import { ResetPasswordDialog } from "@/components/members/reset-password-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const fetchHolidaysAndOverrides = async (slug: string) => {
  const [hResult, oResult] = await Promise.allSettled([
    apiJson<{ holidays: HolidayDTO[] }>(`/api/w/${slug}/holidays`),
    apiJson<{ overrides: DayOverrideRow[] }>(`/api/w/${slug}/day-overrides`),
  ]);

  if (hResult.status === "rejected") {
    toast.error(hResult.reason?.message ?? "Failed to load holidays.");
  }
  if (oResult.status === "rejected") {
    toast.error(oResult.reason?.message ?? "Failed to load overrides.");
  }

  return {
    holidays: hResult.status === "fulfilled" ? hResult.value.holidays : null,
    overrides: oResult.status === "fulfilled" ? oResult.value.overrides : null,
  };
};

export function MembersClient({
  slug,
  currentUserId,
  initialMembers,
}: {
  slug: string;
  currentUserId: string;
  initialMembers?: MemberRow[];
}) {
  const [activeTab, setActiveTab] = React.useState<"members" | "holidays">(
    "members"
  );
  const [members, setMembers] = React.useState<MemberRow[]>(
    initialMembers ?? []
  );
  const [holidays, setHolidays] = React.useState<HolidayDTO[]>([]);
  const [overrides, setOverrides] = React.useState<DayOverrideRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(initialMembers === undefined);
  const [isHolidaysLoading, setIsHolidaysLoading] = React.useState(false);
  const [holidaysLoaded, setHolidaysLoaded] = React.useState(false);
  const [isUpdating, setIsUpdating] = React.useState(false);

  const [memberModalOpen, setMemberModalOpen] = React.useState(false);
  const [editingMember, setEditingMember] = React.useState<MemberRow | null>(
    null
  );
  const [resetTarget, setResetTarget] = React.useState<MemberRow | null>(null);
  const [confirmMember, setConfirmMember] = React.useState<MemberRow | null>(
    null
  );

  const loadMembers = React.useCallback(async () => {
    const data = await apiJson<{ members: MemberRow[] }>(`/api/w/${slug}/members`);
    setMembers(data.members);
  }, [slug]);

  const loadHolidaysAndOverrides = React.useCallback(async () => {
    const data = await fetchHolidaysAndOverrides(slug);
    if (data.holidays) setHolidays(data.holidays);
    if (data.overrides) setOverrides(data.overrides);
    setHolidaysLoaded(true);
  }, [slug]);

  React.useEffect(() => {
    if (initialMembers !== undefined) return;
    let cancelled = false;
    apiJson<{ members: MemberRow[] }>(`/api/w/${slug}/members`)
      .then((data) => {
        if (!cancelled) setMembers(data.members);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : "Failed to load members.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, initialMembers]);

  const handleTabChange = (value: string) => {
    const nextTab = value as "members" | "holidays";
    setActiveTab(nextTab);
    if (nextTab === "holidays" && !holidaysLoaded && !isHolidaysLoading) {
      setIsHolidaysLoading(true);
      void loadHolidaysAndOverrides().finally(() => {
        setIsHolidaysLoading(false);
      });
    }
  };

  const approverCandidates = members.filter(
    (m) =>
      m.status === "active" &&
      (m.roles.includes("manager") || m.roles.includes("admin"))
  );

  const handleToggleStatus = async (member: MemberRow) => {
    setIsUpdating(true);
    try {
      const res = await apiJson<{ status: "active" | "deactivated" }>(
        `/api/w/${slug}/members/${member.membershipId}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            action: "toggleStatus",
            expectedVersion: member.version,
          }),
        }
      );
      toast.success(
        res.status === "deactivated"
          ? `${member.name} deactivated.`
          : `${member.name} reactivated.`
      );
      setConfirmMember(null);
      await loadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-5 p-4 sm:p-6 md:h-screen md:overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Members &amp; Holidays
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Manage employee accounts, roles, passwords, and weekend/holiday unlocks.
          </p>
        </div>

        {activeTab === "members" && (
          <Button
            size="sm"
            onClick={() => {
              setEditingMember(null);
              setMemberModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 size-4" />
            Add Member
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="members">Members ({members.length})</TabsTrigger>
          <TabsTrigger value="holidays">
            {holidaysLoaded
              ? `Holidays & Overrides (${holidays.length})`
              : "Holidays & Overrides"}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {(activeTab === "members" ? isLoading : isHolidaysLoading) ? (
        <Card className="flex-1 overflow-hidden">
          <CardContent className="animate-pulse space-y-3 p-4">
            <div className="h-9 w-full rounded-md bg-muted" />
            <div className="h-11 w-full rounded-md bg-muted/70" />
            <div className="h-11 w-full rounded-md bg-muted/70" />
            <div className="h-11 w-full rounded-md bg-muted/70" />
          </CardContent>
        </Card>
      ) : activeTab === "members" ? (
        <div className="min-h-0 flex-1">
          <Card className="flex max-h-full flex-col overflow-hidden">
            <CardContent className="flex min-h-0 flex-1 flex-col p-0">
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Roles</TableHead>
                      <TableHead>Approver</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((m) => {
                      const isSelf = m.userId === currentUserId;
                      return (
                        <TableRow key={m.membershipId}>
                          <TableCell className="font-medium">
                            {m.name}
                            {isSelf && (
                              <span className="ml-1.5 text-xs text-muted-foreground">
                                (you)
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {m.email}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {m.roles.map((r) => (
                                <Badge
                                  key={r}
                                  variant={
                                    r === "admin"
                                      ? "default"
                                      : r === "manager"
                                      ? "outline"
                                      : "secondary"
                                  }
                                  className={cn(
                                    r === "manager" &&
                                      "border-blue-300 bg-blue-50 text-blue-700"
                                  )}
                                >
                                  {r}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {m.approverName || "—"}
                          </TableCell>
                          <TableCell>
                            {m.status === "active" ? (
                              <Badge
                                variant="outline"
                                className="border-emerald-300 bg-emerald-50 text-emerald-700"
                              >
                                Active
                              </Badge>
                            ) : (
                              <Badge variant="secondary">Deactivated</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="inline-flex items-center gap-1">
                              {m.status === "active" ? (
                                <>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setEditingMember(m);
                                      setMemberModalOpen(true);
                                    }}
                                  >
                                    <Pencil className="mr-1.5 size-3.5" />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    title="Reset password"
                                    onClick={() => setResetTarget(m)}
                                  >
                                    <KeyRound className="size-3.5" />
                                  </Button>
                                  {!isSelf && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      disabled={isUpdating}
                                      title="Deactivate member"
                                      onClick={() => setConfirmMember(m)}
                                    >
                                      <UserX className="size-3.5 text-destructive" />
                                    </Button>
                                  )}
                                </>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={isUpdating}
                                  title="Reactivate member"
                                  onClick={() => setConfirmMember(m)}
                                >
                                  <UserCheck className="mr-1.5 size-3.5 text-emerald-600" />
                                  Reactivate
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <HolidaysTab
            slug={slug}
            members={members}
            holidays={holidays}
            overrides={overrides}
            onChanged={loadHolidaysAndOverrides}
          />
        </div>
      )}

      <MemberFormDialog
        key={`${memberModalOpen}-${editingMember?.membershipId ?? "new"}`}
        slug={slug}
        open={memberModalOpen}
        onOpenChange={setMemberModalOpen}
        editingMember={editingMember}
        approverCandidates={approverCandidates}
        onSaved={loadMembers}
      />

      <ResetPasswordDialog
        key={resetTarget?.userId ?? "none"}
        slug={slug}
        member={resetTarget}
        onClose={() => setResetTarget(null)}
      />

      <ConfirmDialog
        open={confirmMember !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmMember(null);
        }}
        title={
          confirmMember?.status === "active"
            ? "Deactivate member?"
            : "Reactivate member?"
        }
        description={
          confirmMember?.status === "active"
            ? `Deactivate ${confirmMember.name}? They will immediately lose access to sign in, while their past timesheets stay intact.`
            : `Reactivate ${confirmMember?.name ?? ""}? They will be able to sign in and log time again.`
        }
        confirmLabel={
          confirmMember?.status === "active" ? "Deactivate" : "Reactivate"
        }
        confirmVariant={
          confirmMember?.status === "active" ? "destructive" : "default"
        }
        isPending={isUpdating}
        onConfirm={() =>
          confirmMember ? handleToggleStatus(confirmMember) : undefined
        }
      />
    </div>
  );
}
