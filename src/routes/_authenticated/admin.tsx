import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  BadgeCheck,
  BellRing,
  BriefcaseBusiness,
  Check,
  LayoutDashboard,
  Mail,
  Plus,
  Phone,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AppShell } from "@/components/abaji/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { checkAdminAccess } from "@/lib/admin-access";
import { sendModerationNotification } from "@/lib/moderation-notifications";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: () => checkAdminAccess(),
  head: () => ({
    meta: [
      { title: "Admin panel — Abaji Connect" },
      { name: "description", content: "Restricted community administration for Abaji Connect." },
    ],
  }),
  errorComponent: ({ error, reset }) => (
    <AppShell title="Admin panel">
      <div className="p-4">
        <Card>
          <CardHeader>
            <CardTitle>Could not verify admin access</CardTitle>
            <CardDescription>
              {error instanceof Error ? error.message : "The role check failed unexpectedly."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={reset}>
              Try again
            </Button>
            <Button asChild variant="ghost">
              <Link to="/profile">Back to profile</Link>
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
  { value: "roles", label: "User roles", icon: Users, adminOnly: true },
  { value: "businesses", label: "Businesses", icon: BriefcaseBusiness, adminOnly: true },
  { value: "directory", label: "Artisans", icon: BadgeCheck, adminOnly: true },
  { value: "updates", label: "Updates", icon: BellRing, adminOnly: false },
  { value: "contacts", label: "Emergency contacts", icon: Phone, adminOnly: true },
  { value: "notifications", label: "Email", icon: Mail, adminOnly: true },
] as const;
type AdminSection = (typeof SECTIONS)[number]["value"];

function AdminPanel() {
  const access = Route.useLoaderData();

  if (access.state === "unconfigured") {
    return <AccessNotice title="Admin access is not configured" description={access.message} />;
  }

  if (access.state === "denied") {
    return (
      <AccessNotice
        title="Admin access denied"
        description="This account does not have an admin or moderator role. No admin data was loaded."
      />
    );
  }

  return <AuthorizedAdmin role={access.role} />;
}

type AdminData = {
  businesses: Tables<"businesses">[];
  artisans: Tables<"artisans">[];
  updates: Tables<"status_updates">[];
  roles: Tables<"user_roles">[];
  contacts: Tables<"emergency_contacts">[];
};

const EMPTY_ADMIN_DATA: AdminData = {
  businesses: [],
  artisans: [],
  updates: [],
  roles: [],
  contacts: [],
};

function AuthorizedAdmin({ role }: { role: "admin" | "moderator" }) {
  const [section, setSection] = useState<AdminSection>("overview");
  const [data, setData] = useState<AdminData>(EMPTY_ADMIN_DATA);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [userId, setUserId] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "moderator" | "user">("moderator");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactNote, setContactNote] = useState("");

  const load = useCallback(async () => {
    const [businesses, artisans, updates, roles, contacts] = await Promise.all([
      supabase.from("businesses").select("*").order("created_at", { ascending: false }),
      supabase.from("artisans").select("*").order("created_at", { ascending: false }),
      supabase.from("status_updates").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*").order("created_at", { ascending: false }),
      supabase.from("emergency_contacts").select("*").order("name"),
    ]);
    const failure = [businesses, artisans, updates, roles, contacts].find((result) => result.error);
    if (failure?.error) throw failure.error;
    setData({
      businesses: businesses.data ?? [],
      artisans: artisans.data ?? [],
      updates: updates.data ?? [],
      roles: roles.data ?? [],
      contacts: contacts.data ?? [],
    });
    setError("");
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void load().catch((reason: unknown) => {
      if (active) {
        setError(
          reason instanceof Error ? reason.message : "Could not load shared administration data.",
        );
        setLoading(false);
      }
    });
    const channel = supabase
      .channel("admin:community")
      .on("postgres_changes", { event: "*", schema: "public", table: "businesses" }, () => {
        void load().catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Admin refresh failed.");
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "artisans" }, () => {
        void load().catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Admin refresh failed.");
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "status_updates" }, () => {
        void load().catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Admin refresh failed.");
        });
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const perform = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError("");
    setNotice("");
    try {
      await action();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The admin action failed.");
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
          `Business decision saved, but email delivery could not be confirmed: ${
            reason instanceof Error ? reason.message : "Unknown email delivery error."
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
          `Artisan decision saved, but email delivery could not be confirmed: ${
            reason instanceof Error ? reason.message : "Unknown email delivery error."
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

  const saveRole = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedId = userId.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(normalizedId)) {
      setError("Enter a valid Supabase Auth user UUID.");
      return;
    }
    await perform(`role:${normalizedId}:${newRole}`, async () => {
      const { error: actionError } = await supabase
        .from("user_roles")
        .upsert({ user_id: normalizedId, role: newRole }, { onConflict: "user_id,role" });
      if (actionError) throw actionError;
      setUserId("");
    });
  };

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
      <AppShell title="Admin panel">
        <p className="p-6 text-sm text-muted-foreground">Loading shared admin data…</p>
      </AppShell>
    );
  }

  return (
    <AppShell title="Admin panel">
      <div className="space-y-5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">Abaji Connect</p>
            <h2 className="font-display text-2xl font-bold">Community control centre</h2>
          </div>
          <Badge variant="secondary" className="capitalize">
            <Shield className="mr-1 size-3.5" aria-hidden />
            {role}
          </Badge>
        </div>

        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm"
        >
          <p className="font-semibold">Admin authorization and shared data are connected.</p>
          <p className="mt-1 text-muted-foreground">
            Moderation actions are checked again by Supabase row-level security.
          </p>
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
            aria-label="Admin navigation"
            className="h-fit rounded-xl border bg-card p-2 md:sticky md:top-20"
          >
            <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Admin sections
            </p>
            <ul className="grid grid-cols-2 gap-1 md:grid-cols-1">
              {sections.map(({ value, label, icon: Icon }) => (
                <li key={value}>
                  <button
                    type="button"
                    aria-current={section === value ? "page" : undefined}
                    onClick={() => setSection(value)}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${section === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 space-y-4">
            <section aria-label="Overview" hidden={section !== "overview"} className="space-y-3">
              <StatusCard
                title="Role authorization"
                status="Connected"
                description="Access was checked server-side against the signed-in Supabase user."
                icon={<Shield className="size-5" aria-hidden />}
              />
              <StatusCard
                title="Community records"
                status="Connected"
                description={`${data.businesses.length} businesses · ${data.artisans.length} artisans · ${data.updates.length} updates`}
                icon={<BriefcaseBusiness className="size-5" aria-hidden />}
              />
              <StatusCard
                title="Pending verification"
                status={`${data.businesses.filter((item) => item.review_status === "pending").length + data.artisans.filter((item) => item.review_status === "pending").length}`}
                description="Business and artisan listings remain private until approved."
                icon={<Mail className="size-5" aria-hidden />}
              />
            </section>
            <section aria-label="User roles" hidden={section !== "roles"} className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Assign a role</CardTitle>
                  <CardDescription>
                    Use the Supabase Auth user UUID. Roles never use email addresses or passwords.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(event) => void saveRole(event)} className="flex flex-wrap gap-2">
                    <input
                      required
                      value={userId}
                      onChange={(event) => setUserId(event.target.value)}
                      placeholder="Supabase user UUID"
                      aria-label="Supabase user UUID"
                      className="min-w-0 flex-1 rounded-lg border bg-card px-3 py-2"
                    />
                    <select
                      value={newRole}
                      onChange={(event) =>
                        setNewRole(event.target.value as "admin" | "moderator" | "user")
                      }
                      aria-label="Role"
                      className="rounded-lg border bg-card px-3 py-2"
                    >
                      <option value="admin">Admin</option>
                      <option value="moderator">Moderator</option>
                      <option value="user">User</option>
                    </select>
                    <Button type="submit" disabled={busy !== ""}>
                      <Plus className="size-4" /> Assign
                    </Button>
                  </form>
                </CardContent>
              </Card>
              <ul className="space-y-2">
                {data.roles.map((entry) => (
                  <li key={`${entry.user_id}:${entry.role}`}>
                    <Card>
                      <CardContent className="flex items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="break-all font-mono text-sm">{entry.user_id}</p>
                          <Badge variant="secondary" className="mt-1 capitalize">
                            {entry.role}
                          </Badge>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${entry.role} role`}
                          disabled={busy !== ""}
                          onClick={() => void removeRole(entry)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Businesses" hidden={section !== "businesses"}>
              <ModerationList
                title="Business verification"
                empty="No businesses are waiting for review."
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
                title="Artisan verification"
                empty="No directory listings are waiting for review."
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
                {data.updates.length === 0 && (
                  <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No active community updates.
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
                    Only administrators can change shared emergency contacts.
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
                title="Moderation email notifications"
                description="Business and artisan owners are emailed after an administrator approves or rejects a listing. Email failure does not undo the saved decision."
                requirement="Set server-side RESEND_API_KEY and RESEND_FROM_EMAIL to an address verified in Resend."
              />
              <ConfigurationNotice
                title="Admin announcements"
                description="Bulk announcements remain disabled. Recipient opt-in and unsubscribe preferences are not implemented."
                requirement="Do not send bulk announcements until consent and unsubscribe handling are available."
              />
            </section>
          </div>
        </div>
      </div>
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
      {entries.map((entry) => (
        <Card key={entry.id}>
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div className="min-w-0">
              <CardTitle className="text-base">{entry.title}</CardTitle>
              <CardDescription>{entry.detail}</CardDescription>
              {entry.about && <p className="mt-2 text-sm text-muted-foreground">{entry.about}</p>}
            </div>
            <Badge variant="outline">Pending</Badge>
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
    <AppShell title="Admin panel">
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
        <Badge variant={status === "Connected" ? "default" : "outline"}>{status}</Badge>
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
