import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BadgeCheck,
  BellRing,
  BriefcaseBusiness,
  LayoutDashboard,
  Mail,
  Phone,
  Shield,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { AppShell } from "@/components/abaji/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { checkAdminAccess } from "@/lib/admin-access";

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
  { value: "businesses", label: "Businesses", icon: BriefcaseBusiness, adminOnly: false },
  { value: "directory", label: "Artisans", icon: BadgeCheck, adminOnly: false },
  { value: "updates", label: "Updates", icon: BellRing, adminOnly: false },
  { value: "contacts", label: "Emergency contacts", icon: Phone, adminOnly: true },
  { value: "notifications", label: "Email", icon: Mail, adminOnly: true },
] as const;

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

  const sections = SECTIONS.filter((section) => access.role === "admin" || !section.adminOnly);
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
            {access.role}
          </Badge>
        </div>

        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm"
        >
          <p className="font-semibold">Admin authorization is active; shared admin data is not.</p>
          <p className="mt-1 text-muted-foreground">
            Each section stays read-only until its database tables, policies and server operations
            are provisioned. This panel never reads browser-local community data.
          </p>
        </div>

        <Tabs defaultValue="overview">
          <TabsList
            aria-label="Admin sections"
            className="h-auto w-full flex-wrap justify-start gap-1"
          >
            {sections.map(({ value, label, icon: Icon }) => (
              <TabsTrigger key={value} value={value} className="px-3">
                <Icon className="mr-1.5 size-4" aria-hidden />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="overview" className="space-y-3">
            <StatusCard
              title="Role authorization"
              status="Connected"
              description="Access was checked server-side against the signed-in Supabase user."
              icon={<Shield className="size-5" aria-hidden />}
            />
            <StatusCard
              title="Community records"
              status="Not connected"
              description="Businesses, artisans, updates and emergency contacts are not available as shared admin data."
              icon={<BriefcaseBusiness className="size-5" aria-hidden />}
            />
            <StatusCard
              title="Email delivery"
              status="Not enabled"
              description="Resend notifications require a server-side sender, recipient preferences and admin event handlers."
              icon={<Mail className="size-5" aria-hidden />}
            />
          </TabsContent>
          <TabsContent value="roles">
            <UnavailableSection
              title="User roles"
              description="Role assignment is unavailable until a protected user_roles table and server-side role management operation are deployed."
              requirement="Required: user_roles"
            />
          </TabsContent>
          <TabsContent value="businesses">
            <UnavailableSection
              title="Business verification"
              description="Business listings are currently private to each browser account. There is no shared verification queue to review."
              requirement="Required: shared businesses table with row-level security"
            />
          </TabsContent>
          <TabsContent value="directory">
            <UnavailableSection
              title="Artisan directory"
              description="Directory entries are local to their creator and cannot be moderated across accounts yet."
              requirement="Required: shared artisans table with row-level security"
            />
          </TabsContent>
          <TabsContent value="updates">
            <UnavailableSection
              title="Community updates"
              description="Updates are saved locally and expire on this device. Shared review and removal tools are not connected."
              requirement="Required: shared status_updates table with moderation policies"
            />
          </TabsContent>
          <TabsContent value="contacts">
            <UnavailableSection
              title="Emergency contacts"
              description="Only the existing general emergency number is shown in the app. No shared contact editor is available."
              requirement="Required: emergency_contacts table and admin-only write operation"
            />
          </TabsContent>
          <TabsContent value="notifications" className="space-y-3">
            <UnavailableSection
              title="Moderation email notifications"
              description="Approval, rejection and moderation events are not connected to shared records, so there is no event source for these emails."
              requirement="Required: moderation operations and a server-side Resend handler"
            />
            <UnavailableSection
              title="Admin announcements"
              description="Bulk email is disabled until Resend is configured server-side and eligible recipients can be selected using an explicit preference."
              requirement="Required: RESEND_API_KEY, a verified sender, and recipient preferences"
            />
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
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

function UnavailableSection({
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
        <Button className="mt-4" disabled>
          Unavailable until backend is provisioned
        </Button>
      </CardContent>
    </Card>
  );
}
