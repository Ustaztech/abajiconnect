import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Send,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccount } from "@/lib/account";
import { ReportDialog } from "@/components/abaji/ReportDialog";
import { naira, type CatalogItem } from "@/lib/abaji-data";
import {
  addSharedCatalogItem,
  openSharedDirectChat,
  saveBusinessContactPhone,
  useWorkspace,
} from "@/lib/community-store";
import { sendMessage } from "@/lib/chat-store";
import { buildWhatsappLink } from "@/lib/contact-links";

export const Route = createFileRoute("/market/$id")({
  head: () => ({
    meta: [
      { title: "Business — Abaji Market" },
      { name: "description", content: "A community business listing in Abaji." },
      { property: "og:title", content: "Abaji business" },
      { property: "og:description", content: "A locally saved business listing in Abaji." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BusinessPage,
});

function BusinessPage() {
  const { id } = Route.useParams();
  const account = useAccount();
  const signedInAccount = account || null;
  const ownerId = signedInAccount?.id ?? null;
  const navigate = useNavigate();
  const workspace = useWorkspace(ownerId);
  const business = workspace.businesses.find((entry) => entry.id === id);
  const businessOwnerId = business?.ownerId;
  const whatsappContact = business?.contactPhone
    ? buildWhatsappLink(business.contactPhone, `Hello, I'm interested in ${business.name}.`)
    : null;
  const [pick, setPick] = useState<CatalogItem | null>(null);
  const [open, setOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactPhoneInput, setContactPhoneInput] = useState("");
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isOwner = Boolean(ownerId && business?.ownerId === ownerId);
  useEffect(() => {
    setContactPhoneInput(business?.contactPhone ?? "");
  }, [business?.contactPhone]);

  const addItem = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!ownerId || !business || !isOwner) {
        throw new Error("Only the business owner can update this catalog.");
      }
      const amount = Number(price);
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a valid price.");
      await addSharedCatalogItem(ownerId, business.id, { name: itemName, price: amount, unit });
      setItemName("");
      setPrice("");
      setUnit("");
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add this catalog item.");
    } finally {
      setBusy(false);
    }
  };

  const saveContact = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!ownerId || !business || !isOwner) {
        throw new Error("Only the business owner can change seller contact details.");
      }
      await saveBusinessContactPhone(ownerId, business.id, contactPhoneInput);
      setContactOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save seller contact details.");
    } finally {
      setBusy(false);
    }
  };

  if (!business) {
    return (
      <div className="mx-auto min-h-dvh max-w-2xl bg-background p-6 md:border-x">
        <p role={workspace.error ? "alert" : undefined} className="mb-3 text-muted-foreground">
          {workspace.error
            ? `Business data could not load: ${workspace.error}`
            : "This business isn’t available or hasn’t been approved for public listing."}
        </p>
        <Link to="/market" className="text-primary underline">
          Back to market
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh max-w-2xl bg-background pb-24 md:border-x">
      <header className="bg-header px-4 pb-6 pt-3 text-header-foreground">
        <Link
          to="/market"
          aria-label="Back to market"
          className="-ml-2 inline-flex rounded-full p-2"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="mt-2 font-display text-2xl font-bold">{business.name}</h1>
        <p className="opacity-90">{business.category}</p>
        <p className="mt-3 text-sm opacity-90">{business.about}</p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          {business.hours && (
            <span className="flex items-center gap-1">
              <Clock className="size-4" aria-hidden />
              {business.hours}
            </span>
          )}
          <span className="flex items-center gap-1">
            <MapPin className="size-4" aria-hidden />
            {business.ward}
          </span>
          <span className="inline-flex items-center gap-1 text-xs opacity-90">
            {business.verified ? (
              <>
                <BadgeCheck className="size-4" aria-hidden />
                Admin checked
              </>
            ) : (
              "Awaiting admin review"
            )}
          </span>
        </div>
        <div className="mt-2">
          <ReportDialog
            targetKind="business"
            targetId={business.id}
            targetLabel={`business listing for ${business.name}`}
          />
        </div>
      </header>
      <div className="flex items-center justify-between px-4 pb-2 pt-5">
        <h2 className="font-semibold">Catalog</h2>
        {isOwner && (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setContactOpen(true)}>
              <Phone className="size-4" aria-hidden />
              Seller contact
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
              <Plus className="size-4" /> Add item
            </Button>
          </div>
        )}
      </div>
      <ul className="divide-y">
        {business.items.map((item) => (
          <li
            key={item.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{item.name}</p>
              <p className="text-sm text-muted-foreground">
                {naira(item.price)} / {item.unit}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPick(item)}
              className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-2 text-sm font-semibold text-primary"
            >
              <Send className="size-4" aria-hidden />
              Save enquiry
            </button>
          </li>
        ))}
        {business.items.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            {isOwner ? "Your catalog is empty. Add your first item." : "This catalog is empty."}
          </li>
        )}
      </ul>
      {error && !open && !pick && (
        <p role="alert" className="mx-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {(business.contactPhone ||
        whatsappContact ||
        (ownerId && businessOwnerId && businessOwnerId !== ownerId) ||
        (!ownerId && !business.contactPhone)) && (
        <div className="fixed inset-x-0 bottom-0 mx-auto max-w-2xl p-3">
          <div className="flex gap-2">
            {business.contactPhone && (
              <Button asChild type="button" variant="outline" className="flex-1 rounded-full">
                <a href={`tel:${business.contactPhone}`}>
                  <Phone className="size-4" aria-hidden />
                  Call
                </a>
              </Button>
            )}
            {whatsappContact && (
              <Button asChild type="button" variant="outline" className="flex-1 rounded-full">
                <a href={whatsappContact} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-4" aria-hidden />
                  WhatsApp
                </a>
              </Button>
            )}
            {ownerId && businessOwnerId && businessOwnerId !== ownerId && (
              <Button
                type="button"
                className="flex-1 rounded-full"
                onClick={async () => {
                  setError("");
                  try {
                    const chatId = await openSharedDirectChat(ownerId, businessOwnerId);
                    await navigate({ to: "/chat/$id", params: { id: chatId } });
                  } catch (reason) {
                    setError(
                      reason instanceof Error ? reason.message : "Could not open this chat.",
                    );
                  }
                }}
              >
                <MessageCircle className="size-4" aria-hidden />
                Message
              </Button>
            )}
            {!ownerId && !business.contactPhone && (
              <Button asChild className="w-full rounded-full">
                <Link to="/welcome">Sign in to message this business</Link>
              </Button>
            )}
          </div>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add catalog item</DialogTitle>
            <DialogDescription>
              Catalog items are shared with visitors to this approved listing.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={addItem} className="space-y-4">
            <label className="block text-sm font-medium">
              Item name
              <input
                required
                maxLength={100}
                value={itemName}
                onChange={(event) => setItemName(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Price (₦)
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Unit
              <input
                required
                maxLength={40}
                placeholder="each, basket, kg…"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Saving…" : "Add item"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Seller contact details</DialogTitle>
            <DialogDescription>
              This number is public on your approved listing and enables call and WhatsApp
              enquiries. Leave it empty to remove it.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void saveContact(event)} className="space-y-4">
            <label className="block text-sm font-medium">
              Public phone
              <input
                type="tel"
                maxLength={32}
                placeholder="+234 803 123 4567"
                value={contactPhoneInput}
                onChange={(event) => setContactPhoneInput(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Saving…" : "Save seller contact"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      {pick && (
        <SendItemModal
          item={pick}
          recipientId={business.ownerId ?? ""}
          businessId={business.id}
          businessName={business.name}
          contactPhone={business.contactPhone ?? ""}
          ownerId={ownerId}
          onClose={() => setPick(null)}
        />
      )}
    </div>
  );
}

function SendItemModal({
  item,
  recipientId,
  businessId,
  businessName,
  contactPhone,
  ownerId,
  onClose,
}: {
  item: CatalogItem;
  recipientId: string;
  businessId: string;
  businessName: string;
  contactPhone: string;
  ownerId: string | null;
  onClose: () => void;
}) {
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const whatsappEnquiry = buildWhatsappLink(
    contactPhone,
    `Hello ${businessName}, I am interested in ${qty} ${item.unit} of ${item.name} for ${naira(item.price * qty)}. Is it available?`,
  );
  const send = async () => {
    try {
      if (!ownerId) throw new Error("Sign in to contact this business.");
      if (!recipientId) throw new Error("This business does not have a shared account yet.");
      const contactId = await openSharedDirectChat(ownerId, recipientId);
      sendMessage(ownerId, contactId, {
        type: "product",
        businessId,
        itemId: item.id,
        name: item.name,
        price: item.price,
        unit: item.unit,
        qty,
      });
      await navigate({ to: "/chat/$id", params: { id: contactId } });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this enquiry.");
    }
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-title"
        className="w-full max-w-md rounded-t-3xl bg-card p-5 sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="send-title" className="text-lg font-semibold">
              {item.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {naira(item.price)} / {item.unit}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1">
            <X className="size-5" />
          </button>
        </div>
        <div className="my-6 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => setQty((value) => Math.max(1, value - 1))}
            aria-label="Decrease quantity"
            className="grid size-11 place-items-center rounded-full border"
          >
            −
          </button>
          <span
            className="w-10 text-center text-2xl font-bold tabular-nums"
            aria-live="polite"
            aria-label={`Quantity ${qty}`}
          >
            {qty}
          </span>
          <button
            type="button"
            onClick={() => setQty((value) => Math.min(99, value + 1))}
            aria-label="Increase quantity"
            className="grid size-11 place-items-center rounded-full border"
          >
            +
          </button>
        </div>
        {error && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="space-y-2">
          {ownerId ? (
            <button
              type="button"
              onClick={send}
              className="w-full rounded-full bg-primary py-3.5 font-semibold text-primary-foreground"
            >
              Save enquiry · {naira(item.price * qty)}
            </button>
          ) : (
            <Button asChild className="w-full rounded-full">
              <Link to="/welcome">Sign in to send an in-app enquiry</Link>
            </Button>
          )}
          {whatsappEnquiry && (
            <Button asChild variant="outline" className="w-full rounded-full">
              <a href={whatsappEnquiry} target="_blank" rel="noreferrer">
                <MessageCircle className="size-4" aria-hidden />
                Ask seller on WhatsApp
              </a>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
