import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import { VerifiedBadge } from "@/components/abaji/VerifiedBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccount } from "@/lib/account";
import { type Ward, WARDS } from "@/lib/abaji-data";
import { createSharedBusiness, useWorkspace } from "@/lib/community-store";

export const Route = createFileRoute("/market/")({
  head: () => ({
    meta: [
      { title: "Market — Abaji Connect" },
      {
        name: "description",
        content: "Browse community businesses and products in Abaji.",
      },
      { property: "og:title", content: "Abaji Market" },
      { property: "og:description", content: "Browse local businesses in Abaji." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Market,
});

function Market() {
  const account = useAccount();
  const signedInAccount = account || null;
  const ownerId = signedInAccount?.id ?? null;
  const workspace = useWorkspace(ownerId);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [ward, setWard] = useState<Ward>(WARDS[0]);
  const [hours, setHours] = useState("");
  const [about, setAbout] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [query, setQuery] = useState("");
  const [wardFilter, setWardFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const categories = [...new Set(workspace.businesses.map((business) => business.category))].sort(
    (first, second) => first.localeCompare(second),
  );
  const search = query.trim().toLocaleLowerCase();
  const filteredBusinesses = workspace.businesses.filter(
    (business) =>
      (!wardFilter || business.ward === wardFilter) &&
      (!categoryFilter || business.category === categoryFilter) &&
      (!search ||
        [business.name, business.category, business.ward, business.about].some((value) =>
          value.toLocaleLowerCase().includes(search),
        ) ||
        business.items.some((item) => item.name.toLocaleLowerCase().includes(search))),
  );

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (!ownerId) throw new Error("Sign in to create a business listing.");
      await createSharedBusiness(ownerId, { name, category, ward, hours, about, contactPhone });
      setName("");
      setCategory("");
      setHours("");
      setAbout("");
      setContactPhone("");
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create this listing.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Market"
      action={
        ownerId ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Create business listing"
            onClick={() => setOpen(true)}
          >
            <Plus />
          </Button>
        ) : null
      }
    >
      {workspace.error && (
        <p
          role="alert"
          className="mx-4 mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          The market couldn't load: {workspace.error}
        </p>
      )}
      <section aria-label="Find a business" className="space-y-3 px-3 pt-3">
        <label className="flex items-center gap-2 rounded-xl border bg-card px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search businesses, products, or wards"
            aria-label="Search businesses"
            className="min-h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2">
          <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
          <select
            value={wardFilter}
            onChange={(event) => setWardFilter(event.target.value)}
            aria-label="Filter businesses by ward"
            className="min-h-10 min-w-0 rounded-lg border bg-card px-2 text-sm"
          >
            <option value="">All wards</option>
            {WARDS.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filter businesses by category"
            className="min-h-10 min-w-0 rounded-lg border bg-card px-2 text-sm"
          >
            <option value="">All categories</option>
            {categories.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
        </div>
      </section>
      <ul className="space-y-3 p-3">
        {filteredBusinesses.map((business) => (
          <li key={business.id}>
            <Link
              to="/market/$id"
              params={{ id: business.id }}
              className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-2xl border bg-card p-4 hover:bg-muted"
            >
              <Avatar
                initials={business.name
                  .split(/\s+/)
                  .map((word) => word[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
                {...(business.logoUrl ? { src: business.logoUrl } : {})}
              />
              <div className="min-w-0">
                <p className="truncate font-semibold">{business.name}</p>
                <p className="text-sm text-muted-foreground">
                  {business.category} · {business.ward}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {business.verified ? <VerifiedBadge /> : "Under review"} · {business.items.length}{" "}
                  products
                </p>
              </div>
            </Link>
          </li>
        ))}
        {workspace.businesses.length === 0 && (
          <li className="rounded-2xl border border-dashed p-8 text-center">
            <h2 className="font-semibold">No businesses listed yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add your business and products so neighbours can find you.
            </p>
            {ownerId ? (
              <Button className="mt-4 rounded-full" onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Add a business
              </Button>
            ) : (
              <Link
                to="/welcome"
                className="mt-4 inline-block text-sm font-semibold text-primary underline"
              >
                Sign in to create a listing
              </Link>
            )}
          </li>
        )}
        {workspace.businesses.length > 0 && filteredBusinesses.length === 0 && (
          <li className="rounded-2xl border border-dashed p-8 text-center">
            <h2 className="font-semibold">No businesses match those filters</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Try a different name, ward, or category.
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-4 rounded-full"
              onClick={() => {
                setQuery("");
                setWardFilter("");
                setCategoryFilter("");
              }}
            >
              Clear filters
            </Button>
          </li>
        )}
      </ul>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>List a business</DialogTitle>
            <DialogDescription>
              We check business listings before showing them to everyone. Add a phone number only if
              you want customers to contact you.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="max-h-[70dvh] space-y-4 overflow-y-auto">
            <label className="block text-sm font-medium">
              Business name
              <input
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Category
              <input
                required
                maxLength={60}
                placeholder="e.g. Groceries, tailoring"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Ward
              <select
                value={ward}
                onChange={(event) => setWard(event.target.value as Ward)}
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
              Opening hours
              <input
                maxLength={100}
                placeholder="Optional"
                value={hours}
                onChange={(event) => setHours(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Phone number customers can call (optional)
              <input
                type="tel"
                maxLength={32}
                placeholder="+234 803 123 4567"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              About
              <textarea
                maxLength={500}
                value={about}
                onChange={(event) => setAbout(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
                rows={3}
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={submitting} className="w-full rounded-full">
              {submitting ? "Creating…" : "Create listing"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
