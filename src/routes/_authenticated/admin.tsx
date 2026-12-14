import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  BadgeCheck,
  BellRing,
  BriefcaseBusiness,
  Check,
  Flag,
  KeyRound,
  LayoutDashboard,
  Mail,
  Plus,
  Phone,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AppShell } from "@/components/abaji/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Tables } from "@/integrations/supabase/types";
import { checkAdminAccess } from "@/lib/admin-access";
import { isAllowedAdminEmail } from "@/lib/admin-email";
import { sendAdminEmail } from "@/lib/admin-email-send";
import { sendAdminEmailTest } from "@/lib/admin-email-test";
import { sendAdminPasswordReset } from "@/lib/admin-password-reset";
import { setAdminUserActive } from "@/lib/admin-user-status";
import { sendModerationNotification } from "@/lib/moderation-notifications";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: () => checkAdminAccess(),
  head: () => ({
    meta: [
      { title: "Community tools — Abaji Connect" },
      { name: "description", content: "Manage community listings, reports and accounts." },
    ],
  }),
  errorComponent: ({ error, reset }) => (
    <AppShell title="Community tools">
      <div className="p-4">
        <Card>
          <CardHeader>
            <CardTitle>Couldn't open community tools</CardTitle>
            <CardDescription>
              {error instanceof Error
                ? error.message
                : "Please try again. If the problem continues, contact the site owner."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={reset}>
              Try again
            </Button>
            <Button asChild variant="ghost">
              <Link to="/profile">Back to profile and settings</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  ),
  component: AdminPanel,
});

const SECTIONS = [
  { value: "overview", label: "Overview", icon: LayoutDashboard, adminOnly: false },
  { value: "roles", label: "People", icon: Users, adminOnly: true },
  { value: "businesses", label: "Business listings", icon: BriefcaseBusiness, adminOnly: true },
  { value: "directory", label: "Artisan listings", icon: BadgeCheck, adminOnly: true },
  { value: "updates", label: "Community updates", icon: BellRing, adminOnly: false },
  { value: "reports", label: "Member reports", icon: Flag, adminOnly: false },
  { value: "contacts", label: "Emergency contacts", icon: Phone, adminOnly: true },
  { value: "notifications", label: "Email", icon: Mail, adminOnly: true },
] as const;
type AdminSection = (typeof SECTIONS)[number]["value"];
type AssignableRole = "admin" | "moderator" | "poster";
const ASSIGNABLE_ROLES: { value: AssignableRole; label: string }[] = [
  { value: "admin", label: "Community manager" },
  { value: "moderator", label: "Community reviewer" },
  { value: "poster", label: "Can post notices" },
];

function roleLabel(role: string) {
  if (role === "admin") return "Community manager";
  if (role === "moderator") return "Community reviewer";
  if (role === "poster") return "Can post notices";
  return "Member";
}

function actionErrorMessage(reason: unknown) {
  const message = reason instanceof Error ? reason.message : "The change could not be completed.";
  if (/domain is not verified/i.test(message)) {
    return "This sender address hasn't been verified. In Render, change it to no-reply@www.abajiconnect.name.ng, then redeploy.";
  }
  return message;
}

function AdminPanel() {
  const access = Route.useLoaderData();

  if (access.state === "unconfigured") {
    return (
      <AccessNotice
        title="Manager access needs setup"
        description="The main community manager hasn't been set up yet. Contact the site owner."
      />
    );
  }

  if (access.state === "denied") {
    return (
      <AccessNotice
        title="You do not have access"
        description="This area is for approved community managers and reviewers."
      />
    );
  }

  return <AuthorizedAdmin role={access.role} />;
}

type AdminData = {
  businesses: Tables<"businesses">[];
  artisans: Tables<"artisans">[];
  updates: Tables<"status_updates">[];
  announcements: Tables<"community_announcements">[];
  reports: Tables<"moderation_reports">[];
  users: Database["public"]["Functions"]["admin_list_users"]["Returns"];
  contacts: Tables<"emergency_contacts">[];
};

const EMPTY_ADMIN_DATA: AdminData = {
  businesses: [],
  artisans: [],
  updates: [],
  announcements: [],
  reports: [],
  users: [],
  contacts: [],
};

function AuthorizedAdmin({ role }: { role: "admin" | "moderator" }) {
  const deliverAdminEmail = useServerFn(sendAdminEmail);
  const sendEmailTest = useServerFn(sendAdminEmailTest);
  const resetPassword = useServerFn(sendAdminPasswordReset);
  const setUserActive = useServerFn(setAdminUserActive);
  const [section, setSection] = useState<AdminSection>("overview");
  const [data, setData] = useState<AdminData>(EMPTY_ADMIN_DATA);
  const [currentUserId, setCurrentUserId] = useState("");
  const [canResetPasswords, setCanResetPasswords] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [userStatusTarget, setUserStatusTarget] = useState<{
    userId: string;
    name: string;
    active: boolean;
  } | null>(null);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [emailRecipient, setEmailRecipient] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user: currentUser },
      error: currentUserError,
    } = await supabase.auth.getUser();
    if (currentUserError) throw currentUserError;
    const userQuery =
      role === "admin"
        ? supabase.rpc("admin_list_users")
        : Promise.resolve({ data: [], error: null });
    const contactsQuery =
      role === "admin"
        ? supabase.from("emergency_contacts").select("*").order("name")
        : Promise.resolve({ data: [], error: null });
    const [businesses, artisans, updates, announcements, reports, users, contacts] =
      await Promise.all([
        supabase.from("businesses").select("*").order("created_at", { ascending: false }),
        supabase.from("artisans").select("*").order("created_at", { ascending: false }),
        supabase.from("status_updates").select("*").order("created_at", { ascending: false }),
        supabase
          .from("community_announcements")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("moderation_reports").select("*").order("created_at", { ascending: false }),
        userQuery,
        contactsQuery,
      ]);
    const failure = [businesses, artisans, updates, announcements, reports, users, contacts].find(
      (result) => result.error,
    );
    if (failure?.error) throw failure.error;
    setCurrentUserId(currentUser?.id ?? "");
    setCanResetPasswords(isAllowedAdminEmail(currentUser?.email));
    setData({
      businesses: businesses.data ?? [],
      artisans: artisans.data ?? [],
      updates: updates.data ?? [],
      announcements: announcements.data ?? [],
      reports: reports.data ?? [],
      users: users.data ?? [],
      contacts: contacts.data ?? [],
    });
    setError("");
    setLoading(false);
  }, [role]);

  useEffect(() => {
    let active = true;
    void load().catch((reason: unknown) => {
      if (active) {
        setError(
          reason instanceof Error ? reason.message : "Could not load community information.",
        );
        setLoading(false);
      }
    });
    const channel = supabase
      .channel("admin:community")
      .on("postgres_changes", { event: "*", schema: "public", table: "businesses" }, () => {
        void load().catch((reason: unknown) => {
          if (active)
            setError(reason instanceof Error ? reason.message : "Couldn't refresh this page.");
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "artisans" }, () => {
        void load().catch((reason: unknown) => {
          if (active)
            setError(reason instanceof Error ? reason.message : "Couldn't refresh this page.");
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "status_updates" }, () => {
        void load().catch((reason: unknown) => {
          if (active)
            setError(reason instanceof Error ? reason.message : "Couldn't refresh this page.");
        });
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_announcements" },
        () => {
          void load().catch((reason: unknown) => {
            if (active)
              setError(reason instanceof Error ? reason.message : "Couldn't refresh this page.");
          });
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "moderation_reports" }, () => {
        void load().catch((reason: unknown) => {
          if (active)
            setError(reason instanceof Error ? reason.message : "Couldn't refresh this page.");
        });
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const perform = async (key: string, action: () => Promise<unknown>, refresh = true) => {
    setBusy(key);
    setError("");
    setNotice("");
    try {
      await action();
      if (refresh) await load();
    } catch (reason) {
      setError(actionErrorMessage(reason));
    } finally {
      setBusy("");
    }
  };

  const moderateBusiness = (id: string, verified: boolean) =>
    perform(`business:${id}`, async () => {
      const decision = verified ? "approved" : "rejected";
      const { error: actionError } = await supabase
        .from("businesses")
        .update({ review_status: decision })
        .eq("id", id)
        .select("id")
        .single();
      if (actionError) throw actionError;
      try {
        await sendModerationNotification({
          data: { decision, listingId: id, listingType: "business" },
        });
      } catch (reason) {
        setNotice(
          `Business decision saved, but we couldn't email the owner: ${
            reason instanceof Error ? reason.message : "We couldn't send the email."
          }`,
        );
      }
    });

  const moderateArtisan = (id: string, verified: boolean) =>
    perform(`artisan:${id}`, async () => {
      const decision = verified ? "approved" : "rejected";
      const { error: actionError } = await supabase
        .from("artisans")
        .update({ review_status: decision })
        .eq("id", id)
        .select("id")
        .single();
      if (actionError) throw actionError;
      try {
        await sendModerationNotification({
          data: { decision, listingId: id, listingType: "artisan" },
        });
      } catch (reason) {
        setNotice(
          `Artisan decision saved, but we couldn't email the owner: ${
            reason instanceof Error ? reason.message : "We couldn't send the email."
          }`,
        );
      }
    });

  const deleteUpdate = (id: string) =>
    perform(`update:${id}`, async () => {
      const { error: actionError } = await supabase
        .from("status_updates")
        .delete()
        .eq("id", id)
        .select("id")
        .single();
      if (actionError) throw actionError;
    });

  const assignRole = (userId: string, newRole: AssignableRole) =>
    perform(`role:${userId}:${newRole}`, async () => {
      const { error: actionError } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role: newRole });
      if (actionError) throw actionError;
    });

  const removeRole = (entry: Tables<"user_roles">) =>
    perform(`role:${entry.user_id}:${entry.role}`, async () => {
      const { error: actionError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", entry.user_id)
        .eq("role", entry.role)
        .select("user_id")
        .single();
      if (actionError) throw actionError;
    });

  const confirmUserStatusChange = () => {
    if (!userStatusTarget) return;
    const target = userStatusTarget;
    setUserStatusTarget(null);
    void perform(`user-status:${target.userId}`, async () => {
      await setUserActive({ data: { userId: target.userId, active: target.active } });
      setNotice(
        target.active
          ? `${target.name}'s account is active again.`
          : `${target.name}'s account has been disabled.`,
      );
    });
  };

  const requestUserPasswordReset = (userId: string, email: string | null) =>
    perform(`password:${userId}`, async () => {
      await resetPassword({ data: { userId } });
      setNotice(`Password reset email sent to ${email || "the account email address"}.`);
    });

  const sendTestEmail = () =>
    perform(
      "email-test",
      async () => {
        const result = await sendEmailTest({ data: {} });
        setNotice(`Test email sent to ${result.recipient}.`);
      },
      false,
    );

  const sendOneOffEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return perform(
      "email-send",
      async () => {
        const result = await deliverAdminEmail({
          data: {
            recipient: emailRecipient,
            subject: emailSubject,
            body: emailBody,
          },
        });
        setNotice(`Email sent to ${result.recipient}.`);
        setEmailRecipient("");
        setEmailSubject("");
        setEmailBody("");
      },
      false,
    );
  };

  const deleteAnnouncement = (id: string) =>
    perform(`announcement:${id}`, async () => {
      const { error: actionError } = await supabase
        .from("community_announcements")
        .delete()
        .eq("id", id)
        .select("id")
        .single();
      if (actionError) throw actionError;
    });

  const resolveReport = (reportId: string, status: "resolved" | "dismissed") =>
    perform(`report:${reportId}`, async () => {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");
      const { error: actionError } = await supabase
        .from("moderation_reports")
        .update({
          status,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", reportId)
        .eq("status", "open")
        .select("id")
        .single();
      if (actionError) throw actionError;
    });

  const removeReportedContent = (report: Tables<"moderation_reports">) =>
    perform(`remove-report:${report.id}`, async () => {
      const deleteReportedRow = async (table: "businesses" | "artisans" | "status_updates") => {
        const { error: deleteError } = await supabase
          .from(table)
          .delete()
          .eq("id", report.target_id)
          .select("id")
          .single();
        if (deleteError) throw deleteError;
      };
      if (report.target_kind === "business") await deleteReportedRow("businesses");
      else if (report.target_kind === "artisan") await deleteReportedRow("artisans");
      else if (report.target_kind === "status_update") await deleteReportedRow("status_updates");
      else {
        const { error: deleteError } = await supabase
          .from("community_announcements")
          .delete()
          .eq("id", report.target_id)
          .select("id")
          .single();
        if (deleteError) throw deleteError;
      }

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");
      const { error: reviewError } = await supabase
        .from("moderation_reports")
        .update({
          status: "resolved",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", report.id)
        .eq("status", "open")
        .select("id")
        .single();
      if (reviewError) throw reviewError;
    });

  const saveContact = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await perform("contact:new", async () => {
      const { error: actionError } = await supabase.from("emergency_contacts").insert({
        name: contactName.trim(),
        phone: contactPhone.trim(),
        note: contactNote.trim(),
      });
      if (actionError) throw actionError;
      setContactName("");
      setContactPhone("");
      setContactNote("");
    });
  };

  const removeContact = (id: string) =>
    perform(`contact:${id}`, async () => {
      const { error: actionError } = await supabase
        .from("emergency_contacts")
        .delete()
        .eq("id", id)
        .select("id")
        .single();
      if (actionError) throw actionError;
    });

  const sections = SECTIONS.filter((section) => role === "admin" || !section.adminOnly);
  if (loading) {
    return (
      <AppShell title="Community tools">
        <p className="p-6 text-sm text-muted-foreground">Loading community tools…</p>
      </AppShell>
    );
  }

  return (
    <AppShell title="Community tools">
      <div className="space-y-5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">Abaji Connect</p>
            <h2 className="font-display text-2xl font-bold">Community tools</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Review local listings, handle member reports, and manage community accounts.
            </p>
          </div>
          <Badge variant="secondary" className="capitalize">
            <Shield className="mr-1 size-3.5" aria-hidden />
            {roleLabel(role)}
          </Badge>
        </div>

        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm"
        >
          <p className="font-semibold">You’re signed in as a {roleLabel(role).toLowerCase()}.</p>
          <p className="mt-1 text-muted-foreground">Only approved people can make changes here.</p>
        </div>
        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200"
          >
            {notice}
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
          <nav
            aria-label="Community tools"
            className="h-fit rounded-xl border bg-card p-2 md:sticky md:top-20"
          >
            <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Manage
            </p>
            <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-1">
              {sections.map(({ value, label, icon: Icon }) => (
                <li key={value}>
                  <button
                    type="button"
                    aria-current={section === value ? "page" : undefined}
                    onClick={() => setSection(value)}
                    className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${section === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 space-y-4">
            <section aria-label="Overview" hidden={section !== "overview"} className="space-y-3">
              <StatusCard
                title="Your role"
                status="Active"
                description={`You can ${role === "admin" ? "manage accounts and all community content" : "review reports and community updates"}.`}
                icon={<Shield className="size-5" aria-hidden />}
              />
              <StatusCard
                title="Community at a glance"
                status={`${data.reports.filter((report) => report.status === "open").length} open`}
                description={
                  role === "admin"
                    ? `${data.users.length} people · ${data.businesses.length} businesses · ${data.artisans.length} artisans`
                    : "Reports from community members waiting for your review."
                }
                icon={<BriefcaseBusiness className="size-5" aria-hidden />}
              />
              <StatusCard
                title="Listings to review"
                status={`${data.businesses.filter((item) => item.review_status === "pending").length + data.artisans.filter((item) => item.review_status === "pending").length}`}
                description="New business and professional listings waiting for review."
                icon={<Mail className="size-5" aria-hidden />}
              />
            </section>
            <section aria-label="People" hidden={section !== "roles"} className="space-y-3">
              <div>
                <h3 className="font-semibold">People</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Give people access to manage the community, review reports, or publish notices.
                  People can sign in again after you restore their accounts. The main community
                  manager's account is protected.
                </p>
              </div>
              <ul className="space-y-3">
                {data.users.map((user) => {
                  const name = user.name || user.email || "Community member";
                  const isDeactivated = Boolean(
                    user.banned_until && Date.parse(user.banned_until) > Date.now(),
                  );
                  const isPrimaryAdmin = isAllowedAdminEmail(user.email);
                  const rolesToAssign = ASSIGNABLE_ROLES.filter(
                    ({ value }) => !user.roles.includes(value),
                  );
                  return (
                    <li key={user.id}>
                      <Card className={isDeactivated ? "border-destructive/30 opacity-80" : ""}>
                        <CardContent className="space-y-3 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate font-semibold">
                                {user.name || "No name added"}
                              </p>
                              <p className="break-all text-sm text-muted-foreground">
                                {user.email || "No email address"}
                              </p>
                              {(user.ward || user.business) && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {[user.ward, user.business].filter(Boolean).join(" · ")}
                                </p>
                              )}
                            </div>
                            <Badge variant={isDeactivated ? "destructive" : "secondary"}>
                              {isDeactivated ? "Inactive" : "Active"}
                            </Badge>
                          </div>
                          {user.about && (
                            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                              {user.about}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            {user.roles.length ? (
                              user.roles.map((assignedRole) => (
                                <div key={assignedRole} className="inline-flex items-center gap-1">
                                  <Badge variant="outline">{roleLabel(assignedRole)}</Badge>
                                  {assignedRole !== "user" && (
                                    <button
                                      type="button"
                                      aria-label={
                                        assignedRole === "poster"
                                          ? `Remove notice posting access from ${name}`
                                          : `Remove ${roleLabel(assignedRole)} access from ${name}`
                                      }
                                      disabled={
                                        busy !== "" || (assignedRole === "admin" && isPrimaryAdmin)
                                      }
                                      title={
                                        assignedRole === "admin" && isPrimaryAdmin
                                          ? "The main community manager's access can't be removed."
                                          : assignedRole === "poster"
                                            ? "Remove notice posting access"
                                            : `Remove ${roleLabel(assignedRole)} access`
                                      }
                                      onClick={() =>
                                        void removeRole({
                                          user_id: user.id,
                                          role: assignedRole,
                                          created_at: user.created_at,
                                        })
                                      }
                                      className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                                    >
                                      <X className="size-4" aria-hidden />
                                    </button>
                                  )}
                                </div>
                              ))
                            ) : (
                              <Badge variant="outline">Member</Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2 border-t pt-3">
                            {rolesToAssign.map(({ value, label }) => (
                              <Button
                                key={value}
                                type="button"
                                variant="outline"
                                disabled={busy !== ""}
                                onClick={() => void assignRole(user.id, value)}
                                className="min-h-10"
                              >
                                <Plus className="size-4" aria-hidden />
                                {value === "poster"
                                  ? "Allow notice posting"
                                  : `Make ${label.toLowerCase()}`}
                              </Button>
                            ))}
                            <Button
                              type="button"
                              variant={isDeactivated ? "default" : "destructive"}
                              disabled={
                                busy !== "" ||
                                (!isDeactivated && (user.id === currentUserId || isPrimaryAdmin))
                              }
                              onClick={() =>
                                setUserStatusTarget({
                                  userId: user.id,
                                  name,
                                  active: isDeactivated,
                                })
                              }
                              className="min-h-10"
                              title={
                                !isDeactivated && user.id === currentUserId
                                  ? "You can't disable your own account."
                                  : !isDeactivated && isPrimaryAdmin
                                    ? "The main community manager's account can't be disabled."
                                    : undefined
                              }
                            >
                              {isDeactivated ? "Reactivate account" : "Disable account"}
                            </Button>
                            {canResetPasswords && (
                              <Button
                                type="button"
                                variant="ghost"
                                disabled={!user.email || busy !== ""}
                                onClick={() => void requestUserPasswordReset(user.id, user.email)}
                                className="min-h-10"
                              >
                                <KeyRound className="size-4" aria-hidden />
                                Send password reset
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
                {data.users.length === 0 && (
                  <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No accounts were found.
                  </li>
                )}
              </ul>
            </section>
            <section aria-label="Businesses" hidden={section !== "businesses"}>
              <ModerationList
                title="Business listings to review"
                empty="No businesses need review."
                entries={data.businesses
                  .filter((item) => item.review_status === "pending")
                  .map((item) => ({
                    id: item.id,
                    title: item.name,
                    detail: `${item.category} · ${item.ward}`,
                    about: item.about,
                  }))}
                busy={busy}
                onApprove={(id) => void moderateBusiness(id, true)}
                onReject={(id) => void moderateBusiness(id, false)}
              />
            </section>
            <section aria-label="Artisans" hidden={section !== "directory"}>
              <ModerationList
                title="Professional listings to review"
                empty="No professional listings need review."
                entries={data.artisans
                  .filter((item) => item.review_status === "pending")
                  .map((item) => ({
                    id: item.id,
                    title: item.name,
                    detail: `${item.trade} · ${item.ward}`,
                    about: item.about,
                  }))}
                busy={busy}
                onApprove={(id) => void moderateArtisan(id, true)}
                onReject={(id) => void moderateArtisan(id, false)}
              />
            </section>
            <section aria-label="Updates" hidden={section !== "updates"}>
              <ul className="space-y-2">
                {data.updates.map((update) => (
                  <li key={update.id}>
                    <Card>
                      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 p-4">
                        <div className="min-w-0">
                          <CardTitle className="text-base">{update.author_name}</CardTitle>
                          <CardDescription className="mt-1 break-words">
                            {update.text}
                          </CardDescription>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove update"
                          disabled={busy !== ""}
                          onClick={() => void deleteUpdate(update.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </CardHeader>
                    </Card>
                  </li>
                ))}
                {data.announcements.map((announcement) => (
                  <li key={announcement.id}>
                    <Card>
                      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 p-4">
                        <div className="min-w-0">
                          <CardTitle className="text-base">{announcement.title}</CardTitle>
                          <CardDescription className="mt-1 whitespace-pre-wrap">
                            {announcement.body}
                          </CardDescription>
                          <p className="mt-1 break-all text-xs text-muted-foreground">
                            {announcement.ward
                              ? `Neighbourhood: ${announcement.ward}`
                              : "Community notice"}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove community notice"
                          disabled={busy !== ""}
                          onClick={() => void deleteAnnouncement(announcement.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </CardHeader>
                    </Card>
                  </li>
                ))}
                {data.updates.length === 0 && data.announcements.length === 0 && (
                  <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No current community updates.
                  </li>
                )}
              </ul>
            </section>
            <section aria-label="Reports" hidden={section !== "reports"} className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Review what was reported and why. Community managers can remove items. Reviewers can
                close reports or mark them as handled.
              </p>
              <ul className="space-y-3">
                {data.reports
                  .filter((report) => report.status === "open")
                  .map((report) => {
                    const targetTitle =
                      report.target_kind === "business"
                        ? data.businesses.find((item) => item.id === report.target_id)?.name
                        : report.target_kind === "artisan"
                          ? data.artisans.find((item) => item.id === report.target_id)?.name
                          : report.target_kind === "status_update"
                            ? data.updates.find((item) => item.id === report.target_id)?.author_name
                            : data.announcements.find((item) => item.id === report.target_id)
                                ?.title;
                    return (
                      <li key={report.id}>
                        <Card>
                          <CardHeader>
                            <CardTitle className="text-base">
                              {report.target_kind === "business"
                                ? "Business listing"
                                : report.target_kind === "artisan"
                                  ? "Professional listing"
                                  : report.target_kind === "status_update"
                                    ? "Status"
                                    : "Community notice"}
                              {targetTitle ? `: ${targetTitle}` : ""}
                            </CardTitle>
                            <CardDescription className="break-all">
                              Reported by a community member
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            <p className="whitespace-pre-wrap text-sm">{report.reason}</p>
                            <div className="flex flex-wrap justify-end gap-2">
                              {role === "admin" && (
                                <Button
                                  type="button"
                                  variant="destructive"
                                  disabled={busy !== ""}
                                  onClick={() => void removeReportedContent(report)}
                                >
                                  <Trash2 className="size-4" aria-hidden />
                                  Remove item
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="outline"
                                disabled={busy !== ""}
                                onClick={() => void resolveReport(report.id, "dismissed")}
                              >
                                Close report
                              </Button>
                              <Button
                                type="button"
                                disabled={busy !== ""}
                                onClick={() => void resolveReport(report.id, "resolved")}
                              >
                                <Check className="size-4" aria-hidden />
                                Mark handled
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      </li>
                    );
                  })}
                {data.reports.every((report) => report.status !== "open") && (
                  <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No open reports right now.
                  </li>
                )}
              </ul>
            </section>
            <section
              aria-label="Emergency contacts"
              hidden={section !== "contacts"}
              className="space-y-4"
            >
              <Card>
                <CardHeader>
                  <CardTitle>Add emergency contact</CardTitle>
                  <CardDescription>
                    Only community managers can change emergency contacts.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(event) => void saveContact(event)} className="space-y-3">
                    <input
                      required
                      maxLength={100}
                      value={contactName}
                      onChange={(event) => setContactName(event.target.value)}
                      placeholder="Contact name"
                      aria-label="Contact name"
                      className="w-full rounded-lg border bg-card px-3 py-2"
                    />
                    <input
                      required
                      type="tel"
                      maxLength={32}
                      value={contactPhone}
                      onChange={(event) => setContactPhone(event.target.value)}
                      placeholder="Phone number"
                      aria-label="Phone number"
                      className="w-full rounded-lg border bg-card px-3 py-2"
                    />
                    <input
                      maxLength={300}
                      value={contactNote}
                      onChange={(event) => setContactNote(event.target.value)}
                      placeholder="Note (optional)"
                      aria-label="Note"
                      className="w-full rounded-lg border bg-card px-3 py-2"
                    />
                    <Button type="submit" disabled={busy !== ""}>
                      <Plus className="size-4" /> Add contact
                    </Button>
                  </form>
                </CardContent>
              </Card>
              <ul className="space-y-2">
                {data.contacts.map((contact) => (
                  <li key={contact.id}>
                    <Card>
                      <CardContent className="flex items-center justify-between gap-3 p-3">
                        <div>
                          <p className="font-semibold">{contact.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {contact.phone}
                            {contact.note ? ` · ${contact.note}` : ""}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${contact.name}`}
                          disabled={busy !== ""}
                          onClick={() => void removeContact(contact.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
            <section
              aria-label="Email notifications"
              hidden={section !== "notifications"}
              className="space-y-3"
            >
              <ConfigurationNotice
                title="Listing decision emails"
                description="Business and artisan owners receive an email after a listing is approved or declined."
                requirement="If emails don't send, check that the sender address in Render ends in @www.abajiconnect.name.ng, then save and redeploy."
              />
              <ConfigurationNotice
                title="Welcome email"
                description="New members receive a welcome message with a link to Abaji Connect."
                requirement="If welcome messages don't arrive, ask the site owner to check the sender address and app website link in Render."
              />
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
                <div>
                  <p className="font-semibold">Send a test email</p>
                  <p className="text-sm text-muted-foreground">
                    Send a test email to the main community manager.
                  </p>
                </div>
                <Button type="button" disabled={busy !== ""} onClick={() => void sendTestEmail()}>
                  <Mail className="size-4" aria-hidden />
                  {busy === "email-test" ? "Sending…" : "Send test email"}
                </Button>
              </div>
              <form
                onSubmit={(event) => void sendOneOffEmail(event)}
                className="space-y-4 rounded-xl border bg-card p-4"
              >
                <div>
                  <h3 className="font-semibold">Send an email</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Send a message to one person at a time. Only contact people who expect to hear
                    from you.
                  </p>
                </div>
                <label className="block space-y-1.5 text-sm font-medium">
                  Recipient email
                  <input
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    value={emailRecipient}
                    onChange={(event) => setEmailRecipient(event.target.value)}
                    className="min-h-11 w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  />
                </label>
                <label className="block space-y-1.5 text-sm font-medium">
                  Subject
                  <input
                    required
                    maxLength={160}
                    value={emailSubject}
                    onChange={(event) => setEmailSubject(event.target.value)}
                    className="min-h-11 w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  />
                </label>
                <label className="block space-y-1.5 text-sm font-medium">
                  Message
                  <textarea
                    required
                    maxLength={10_000}
                    rows={6}
                    value={emailBody}
                    onChange={(event) => setEmailBody(event.target.value)}
                    className="w-full rounded-lg border bg-background px-3 py-3 font-normal"
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    {emailBody.length.toLocaleString()}/10,000 characters
                  </span>
                  <Button
                    type="submit"
                    disabled={
                      busy !== "" ||
                      !emailRecipient.trim() ||
                      !emailSubject.trim() ||
                      !emailBody.trim()
                    }
                    className="min-h-11 rounded-full"
                  >
                    <Mail className="size-4" aria-hidden />
                    {busy === "email-send" ? "Sending…" : "Send email"}
                  </Button>
                </div>
              </form>
              <ConfigurationNotice
                title="Group messages"
                description="Emailing a large group is not available."
                requirement="Use individual emails until members can choose to receive group messages and stop them at any time."
              />
            </section>
          </div>
        </div>
      </div>
      <AlertDialog
        open={Boolean(userStatusTarget)}
        onOpenChange={(open) => {
          if (!open) setUserStatusTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {userStatusTarget?.active ? "Reactivate this account?" : "Disable this account?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {userStatusTarget?.active
                ? `${userStatusTarget.name} will be able to sign in again.`
                : `${userStatusTarget?.name} won't be able to sign in. Their profile and content will stay, and you can reactivate the account later.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmUserStatusChange}
              className={
                userStatusTarget?.active
                  ? undefined
                  : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
              }
            >
              {userStatusTarget?.active ? "Reactivate account" : "Disable account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

function ModerationList({
  title,
  empty,
  entries,
  busy,
  onApprove,
  onReject,
}: {
  title: string;
  empty: string;
  entries: { id: string; title: string; detail: string; about: string }[];
  busy: string;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Review the details before approving a listing. The “Reviewed” label means the community team
        checked it; it isn't a guarantee of service quality.
      </p>
      {entries.map((entry) => (
        <Card key={entry.id}>
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div className="min-w-0">
              <CardTitle className="text-base">{entry.title}</CardTitle>
              <CardDescription>{entry.detail}</CardDescription>
              {entry.about && <p className="mt-2 text-sm text-muted-foreground">{entry.about}</p>}
            </div>
            <Badge variant="outline">Needs review</Badge>
          </CardHeader>
          <CardContent className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy !== ""}
              onClick={() => onReject(entry.id)}
            >
              <X className="size-4" /> Reject
            </Button>
            <Button type="button" disabled={busy !== ""} onClick={() => onApprove(entry.id)}>
              <Check className="size-4" /> Approve
            </Button>
          </CardContent>
        </Card>
      ))}
      {entries.length === 0 && (
        <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {empty}
        </div>
      )}
    </section>
  );
}

function AccessNotice({ title, description }: { title: string; description: string }) {
  return (
    <AppShell title="Community tools">
      <div className="p-4">
        <Card>
          <CardHeader>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/profile">Back to profile</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function StatusCard({
  title,
  status,
  description,
  icon,
}: {
  title: string;
  status: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <span className="text-muted-foreground">{icon}</span>
      </CardHeader>
      <CardContent>
        <Badge variant={status === "Active" ? "default" : "outline"}>{status}</Badge>
      </CardContent>
    </Card>
  );
}

function ConfigurationNotice({
  title,
  description,
  requirement,
}: {
  title: string;
  description: string;
  requirement: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{requirement}</p>
      </CardContent>
    </Card>
  );
}
