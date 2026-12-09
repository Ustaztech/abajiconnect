import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Clock, MapPin, MessageCircle, Plus, Send, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccount } from "@/lib/account";
import { naira, type CatalogItem } from "@/lib/abaji-data";
import { addSharedCatalogItem, openSharedDirectChat, useWorkspace } from "@/lib/community-store";
import { sendMessage } from "@/lib/chat-store";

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
  const [pick, setPick] = useState<CatalogItem | null>(null);
  const [open, setOpen] = useState(false);
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isOwner = Boolean(ownerId && business?.ownerId === ownerId);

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
          <span className="text-xs opacity-80">
            {business.verified ? "Verified" : "Not verified"}
          </span>
        </div>
      </header>
      <div className="flex items-center justify-between px-4 pb-2 pt-5">
        <h2 className="font-semibold">Catalog</h2>
        {isOwner && (
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add item
          </Button>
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
      {ownerId && businessOwnerId && businessOwnerId !== ownerId && (
        <div className="fixed inset-x-0 bottom-0 mx-auto max-w-2xl p-3">
          <Button
            type="button"
            className="w-full rounded-full py-3.5"
            onClick={async () => {
              setError("");
              try {
                const chatId = await openSharedDirectChat(ownerId, businessOwnerId);
                await navigate({ to: "/chat/$id", params: { id: chatId } });
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "Could not open this chat.");
              }
            }}
          >
            <MessageCircle className="size-5" aria-hidden />
            Message business
          </Button>
        </div>
      )}
      {!ownerId && businessOwnerId && (
        <div className="fixed inset-x-0 bottom-0 mx-auto max-w-2xl p-3">
          <Link
            to="/welcome"
            className="flex w-full items-center justify-center rounded-full bg-primary py-3.5 font-semibold text-primary-foreground shadow-lg"
          >
            Sign in to message this business
          </Link>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add catalog item</DialogTitle>
            <DialogDescription>
              Catalog items are shared with visitors to this verified business.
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
      {pick && (
        <SendItemModal
          item={pick}
          recipientId={business.ownerId ?? ""}
          businessId={business.id}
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
  ownerId,
  onClose,
}: {
  item: CatalogItem;
  recipientId: string;
  businessId: string;
  ownerId: string | null;
  onClose: () => void;
}) {
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const navigate = useNavigate();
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
        <button
          type="button"
          onClick={send}
          className="w-full rounded-full bg-primary py-3.5 font-semibold text-primary-foreground"
        >
          Save enquiry · {naira(item.price * qty)}
        </button>
      </div>
    </div>
  );
}
