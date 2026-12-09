import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, MessageCircle, Phone, Plus, Siren } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import { Button } from "@/components/ui/button";
import { ReportDialog } from "@/components/abaji/ReportDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccount } from "@/lib/account";
import { EMERGENCY, type Ward, WARDS } from "@/lib/abaji-data";
import {
  createSharedArtisan,
  getVisibleProfileAvatarUrls,
  useWorkspace,
} from "@/lib/community-store";
import { buildWhatsappLink } from "@/lib/contact-links";

export const Route = createFileRoute("/directory")({
  head: () => ({
    meta: [
      { title: "Directory — Abaji Connect" },
      {
        name: "description",
        content: "Browse and create professional directory entries in Abaji.",
      },
      { property: "og:title", content: "Abaji Directory" },
      {
        property: "og:description",
        content: "Local professionals and emergency contacts in Abaji.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Directory,
});

function Directory() {
  const account = useAccount();
  const signedInAccount = account || null;
  const ownerId = signedInAccount?.id ?? null;
  const workspace = useWorkspace(ownerId);
  const [q, setQ] = useState("");
  const [ward, setWard] = useState("");
  const [tradeFilter, setTradeFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(signedInAccount?.name ?? "");
  const [trade, setTrade] = useState("");
  const [email, setEmail] = useState(signedInAccount?.email ?? "");
  const [phone, setPhone] = useState("");
  const [artisanWard, setArtisanWard] = useState<Ward>(
    WARDS.find((entry) => entry === signedInAccount?.ward) ?? WARDS[0],
  );
  const [about, setAbout] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const query = q.trim().toLocaleLowerCase();
  const tradeOptions = [...new Set(workspace.artisans.map((artisan) => artisan.trade))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  const list = workspace.artisans
    .filter(
      (artisan) =>
        `${artisan.trade} ${artisan.name}`.toLocaleLowerCase().includes(query) &&
        (!ward || artisan.ward === ward) &&
        (!tradeFilter || artisan.trade === tradeFilter),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const avatarUserIds = [
    ...new Set(list.flatMap((artisan) => (artisan.userId ? [artisan.userId] : []))),
  ].sort();
  const avatarUserIdsKey = avatarUserIds.join(",");
  const [avatarUrls, setAvatarUrls] = useState<Map<string, string>>(new Map());
  const [avatarError, setAvatarError] = useState("");
  const emergencyContacts = [...EMERGENCY, ...workspace.emergencyContacts];

  useEffect(() => {
    let active = true;
    if (!avatarUserIdsKey) {
      setAvatarUrls(new Map());
      setAvatarError("");
      return () => {
        active = false;
      };
    }
    void getVisibleProfileAvatarUrls(avatarUserIdsKey.split(","))
      .then((urls) => {
        if (active) {
          setAvatarUrls(urls);
          setAvatarError("");
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setAvatarError(
            reason instanceof Error ? reason.message : "Could not load visible profile photos.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [avatarUserIdsKey]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (!ownerId) throw new Error("Sign in to add a directory entry.");
      await createSharedArtisan(ownerId, { name, trade, ward: artisanWard, email, phone, about });
      setOpen(false);
      setTrade("");
      setPhone("");
      setAbout("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this directory entry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Directory"
      action={
        ownerId ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Add directory listing"
            onClick={() => setOpen(true)}
          >
            <Plus />
          </Button>
        ) : null
      }
    >
      <section
        aria-labelledby="emergency-contacts"
        className="m-3 rounded-2xl bg-destructive/10 p-4"
      >
        <h2
          id="emergency-contacts"
          className="flex items-center gap-2 font-semibold text-destructive"
        >
          <Siren className="size-5" aria-hidden />
          Emergency contact
        </h2>
        <ul className="mt-2 space-y-1">
          {emergencyContacts.map((contact) => (
            <li key={contact.id ?? contact.name}>
              <a
                href={`tel:${contact.phone}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg py-2"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{contact.name}</span>
                  <span className="text-xs text-muted-foreground">{contact.note}</span>
                </span>
                <Phone className="size-5 text-destructive" aria-label={`Call ${contact.name}`} />
              </a>
            </li>
          ))}
        </ul>
      </section>
      {workspace.error && (
        <p
          role="alert"
          className="mx-4 mb-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          Shared directory data could not load: {workspace.error}
        </p>
      )}
      {avatarError && (
        <p
          role="alert"
          className="mx-4 mb-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          Profile photos could not load: {avatarError}
        </p>
      )}
      <p className="px-4 pb-3 text-xs text-muted-foreground">
        Listings marked “Admin checked” were reviewed by a community administrator; this is not a
        guarantee of work quality.
      </p>
      <div className="flex flex-wrap gap-2 px-3">
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Plumber, mechanic…"
          aria-label="Search professionals"
          className="min-w-0 flex-1 rounded-full bg-muted px-4 py-2.5 outline-hidden"
        />
        <select
          value={ward}
          onChange={(event) => setWard(event.target.value)}
          aria-label="Filter by ward"
          className="rounded-full bg-muted px-3 py-2.5"
        >
          <option value="">All wards</option>
          {WARDS.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
        <select
          value={tradeFilter}
          onChange={(event) => setTradeFilter(event.target.value)}
          aria-label="Filter by trade"
          className="rounded-full bg-muted px-3 py-2.5"
        >
          <option value="">All trades</option>
          {tradeOptions.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
      </div>
      <ul className="divide-y p-1">
        {list.map((artisan) => {
          const avatarUrl = artisan.userId ? avatarUrls.get(artisan.userId) : undefined;
          const whatsappUrl = buildWhatsappLink(artisan.phone);
          return (
            <li
              key={artisan.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <Avatar
                    initials={artisan.name
                      .split(/\s+/)
                      .map((word) => word[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                    {...(avatarUrl ? { src: avatarUrl } : {})}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{artisan.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {artisan.trade} · {artisan.ward}
                    </p>
                  </div>
                </div>
                {artisan.verified && (
                  <span
                    title="Reviewed by a community administrator"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary"
                  >
                    <BadgeCheck className="size-3.5" aria-hidden />
                    Admin checked
                  </span>
                )}
                <a
                  href={`mailto:${artisan.email}`}
                  className="break-all text-sm text-primary underline"
                >
                  {artisan.email}
                </a>
                {artisan.about && (
                  <p className="mt-1 text-sm text-muted-foreground">{artisan.about}</p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1">
                {artisan.phone && (
                  <>
                    <a
                      href={`tel:${artisan.phone}`}
                      aria-label={`Call ${artisan.name}`}
                      className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground"
                    >
                      <Phone className="size-5" />
                    </a>
                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`WhatsApp ${artisan.name}`}
                        className="grid size-10 place-items-center rounded-full bg-muted text-primary"
                      >
                        <MessageCircle className="size-5" />
                      </a>
                    )}
                  </>
                )}
                <ReportDialog
                  targetKind="artisan"
                  targetId={artisan.id}
                  targetLabel={`listing for ${artisan.name}`}
                />
              </div>
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {workspace.artisans.length
                ? "No professionals match."
                : "No local professionals have added a listing yet."}
            </p>
            {ownerId && (
              <Button className="mt-4 rounded-full" onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Add a listing
              </Button>
            )}
          </li>
        )}
      </ul>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a directory listing</DialogTitle>
            <DialogDescription>
              Listings are reviewed by an administrator before appearing publicly. An “Admin
              checked” badge is not a guarantee of work quality.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="max-h-[70dvh] space-y-4 overflow-y-auto">
            <label className="block text-sm font-medium">
              Name
              <input
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Trade or profession
              <input
                required
                maxLength={80}
                value={trade}
                onChange={(event) => setTrade(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Ward
              <select
                value={artisanWard}
                onChange={(event) => setArtisanWard(event.target.value as Ward)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              >
                {WARDS.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Email
              <input
                required
                type="email"
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Phone (optional)
              <input
                type="tel"
                maxLength={32}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              About
              <textarea
                maxLength={300}
                value={about}
                onChange={(event) => setAbout(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={submitting} className="w-full rounded-full">
              {submitting ? "Saving…" : "Save listing"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
