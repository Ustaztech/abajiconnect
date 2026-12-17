import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Clock,
  Inbox,
  ImagePlus,
  MapPin,
  MessageCircle,
  Minus,
  Pencil,
  Phone,
  Plus,
  Send,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/abaji/AppShell";
import { Button } from "@/components/ui/button";
import { VerifiedBadge } from "@/components/abaji/VerifiedBadge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccount } from "@/lib/account";
import { ReportDialog } from "@/components/abaji/ReportDialog";
import { naira, type CatalogItem, type Ward, WARDS } from "@/lib/abaji-data";
import {
  addSharedCatalogItem,
  buildBusinessOrderEnquiry,
  listBusinessEnquiries,
  openSharedDirectChat,
  removeSharedCatalogItem,
  saveBusinessContactPhone,
  saveSharedBusinessProfile,
  saveSharedBusinessLogo,
  updateSharedCatalogItem,
  uploadBusinessCatalogImage,
  type BusinessEnquiry,
  useWorkspace,
} from "@/lib/community-store";
import { compressImage, sendMessage } from "@/lib/chat-store";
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
  const businessId = business?.id;
  const businessOwnerId = business?.ownerId;
  const whatsappContact = business?.contactPhone
    ? buildWhatsappLink(business.contactPhone, `Hello, I'm interested in ${business.name}.`)
    : null;
  const [pick, setPick] = useState<CatalogItem | null>(null);
  const [open, setOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [enquiriesOpen, setEnquiriesOpen] = useState(false);
  const [editItem, setEditItem] = useState<CatalogItem | null>(null);
  const [removeItem, setRemoveItem] = useState<CatalogItem | null>(null);
  const [enquiries, setEnquiries] = useState<BusinessEnquiry[]>([]);
  const [enquiriesLoading, setEnquiriesLoading] = useState(false);
  const [enquiriesError, setEnquiriesError] = useState("");
  const [contactPhoneInput, setContactPhoneInput] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileCategory, setProfileCategory] = useState("");
  const [profileWard, setProfileWard] = useState<Ward>(WARDS[0]);
  const [profileHours, setProfileHours] = useState("");
  const [profileAbout, setProfileAbout] = useState("");
  const [profileTouched, setProfileTouched] = useState(false);
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [productImage, setProductImage] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [sendingCart, setSendingCart] = useState(false);
  const sendingCartRef = useRef(false);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editInStock, setEditInStock] = useState(true);
  const [editImage, setEditImage] = useState<File | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const isOwner = Boolean(ownerId && business?.ownerId === ownerId);
  useEffect(() => {
    setContactPhoneInput(business?.contactPhone ?? "");
  }, [business?.contactPhone]);

  useEffect(() => {
    if (profileTouched) return;
    if (!business) return;
    setProfileName(business.name);
    setProfileCategory(business.category);
    setProfileWard(business.ward);
    setProfileHours(business.hours);
    setProfileAbout(business.about);
  }, [business, profileTouched]);

  useEffect(() => {
    if (!enquiriesOpen || !ownerId || !businessId) return;
    let active = true;
    setEnquiriesLoading(true);
    setEnquiriesError("");
    void listBusinessEnquiries(ownerId, businessId)
      .then((result) => {
        if (active) setEnquiries(result);
      })
      .catch((reason: unknown) => {
        if (active) {
          setEnquiriesError(
            reason instanceof Error ? reason.message : "Could not load business enquiries.",
          );
        }
      })
      .finally(() => {
        if (active) setEnquiriesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [enquiriesOpen, ownerId, businessId]);

  useEffect(() => {
    if (!editItem) return;
    setEditName(editItem.name);
    setEditPrice(String(editItem.price));
    setEditUnit(editItem.unit);
    setEditInStock(editItem.inStock);
    setEditImage(null);
  }, [editItem]);

  const addItem = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    let uploadedImage: { path: string; url: string } | undefined;
    try {
      if (!ownerId || !business || !isOwner) {
        throw new Error("Only the business owner can change this product list.");
      }
      const amount = Number(price);
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a valid price.");
      if (productImage) {
        const compressedImage = await prepareCatalogImage(productImage);
        uploadedImage = await uploadBusinessCatalogImage(
          ownerId,
          business.id,
          compressedImage,
          "products",
        );
      }
      await addSharedCatalogItem(ownerId, business.id, {
        name: itemName,
        price: amount,
        unit,
        ...(uploadedImage ? { image: uploadedImage } : {}),
      });
      setItemName("");
      setPrice("");
      setUnit("");
      setProductImage(null);
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't add this product.");
    } finally {
      setBusy(false);
    }
  };

  const changeLogo = async (file: File | undefined) => {
    if (!file || !ownerId || !business || !isOwner) return;
    setError("");
    setNotice("");
    setLogoBusy(true);
    try {
      const uploadedImage = await uploadBusinessCatalogImage(
        ownerId,
        business.id,
        await prepareCatalogImage(file),
        "logo",
      );
      const result = await saveSharedBusinessLogo(ownerId, business.id, uploadedImage);
      setNotice(result.warning ?? "Store logo updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update the store logo.");
    } finally {
      setLogoBusy(false);
      if (logoInput.current) logoInput.current.value = "";
    }
  };

  const quantityForItem = (itemId: string) => cart[itemId] ?? 0;
  const cartItems = business
    ? business.items.filter((item) => item.inStock && quantityForItem(item.id) > 0)
    : [];
  const cartTotal = cartItems.reduce((sum, item) => sum + item.price * quantityForItem(item.id), 0);
  const sendCart = async () => {
    if (sendingCartRef.current) return;
    sendingCartRef.current = true;
    setSendingCart(true);
    try {
      if (!ownerId) throw new Error("Sign in to send an order enquiry.");
      if (!businessOwnerId || businessOwnerId === ownerId) {
        throw new Error("The business owner isn't available to receive this enquiry.");
      }
      if (cartItems.length === 0) throw new Error("Add an available product to your cart first.");
      const chatId = await openSharedDirectChat(ownerId, businessOwnerId);
      sendMessage(ownerId, chatId, {
        type: "text",
        text: buildBusinessOrderEnquiry(
          business.name,
          cartItems.map((item) => ({
            name: item.name,
            unit: item.unit,
            price: item.price,
            quantity: quantityForItem(item.id),
          })),
        ),
      });
      setCart({});
      await navigate({ to: "/chat/$id", params: { id: chatId } });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't send your order enquiry.");
    } finally {
      sendingCartRef.current = false;
      setSendingCart(false);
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

  const saveBusinessProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!ownerId || !business || !isOwner) {
        throw new Error("Only the business owner can update this listing.");
      }
      await saveSharedBusinessProfile(ownerId, business.id, {
        name: profileName,
        category: profileCategory,
        ward: profileWard,
        hours: profileHours,
        about: profileAbout,
      });
      setProfileTouched(true);
      setProfileOpen(false);
      setNotice("Business details updated and sent for review.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this listing.");
    } finally {
      setBusy(false);
    }
  };

  const saveItem = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!ownerId || !business || !isOwner || !editItem) {
        throw new Error("Only the business owner can change this product.");
      }
      const amount = Number(editPrice);
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a valid price.");
      const image = editImage
        ? await uploadBusinessCatalogImage(
            ownerId,
            business.id,
            await prepareCatalogImage(editImage),
            "products",
          )
        : undefined;
      const result = await updateSharedCatalogItem(ownerId, business.id, editItem.id, {
        name: editName,
        price: amount,
        unit: editUnit,
        inStock: editInStock,
        ...(image ? { image } : {}),
      });
      setEditItem(null);
      setNotice(result.warning ?? "Product updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this product.");
    } finally {
      setBusy(false);
    }
  };

  const toggleItemStock = async (item: CatalogItem) => {
    if (!ownerId || !business) return;
    setError("");
    setBusy(true);
    try {
      const result = await updateSharedCatalogItem(ownerId, business.id, item.id, {
        name: item.name,
        price: item.price,
        unit: item.unit,
        inStock: !item.inStock,
      });
      setNotice(
        result.warning ??
          (item.inStock ? "Product marked out of stock." : "Product is back in stock."),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update product availability.");
    } finally {
      setBusy(false);
    }
  };

  const deleteItem = async () => {
    if (!ownerId || !business || !removeItem) return;
    setError("");
    setBusy(true);
    try {
      const result = await removeSharedCatalogItem(ownerId, business.id, removeItem.id);
      setRemoveItem(null);
      setNotice(result.warning ?? "Product removed.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove this product.");
    } finally {
      setBusy(false);
    }
  };

  if (!business) {
    return (
      <div className="mx-auto min-h-dvh max-w-2xl bg-background p-6 md:border-x">
        <p role={workspace.error ? "alert" : undefined} className="mb-3 text-muted-foreground">
          {workspace.error
            ? `Business details couldn't load: ${workspace.error}`
            : "This business isn't available yet."}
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
        <div className="mt-2 flex items-center gap-3">
          <Avatar
            initials={business.name
              .split(/\s+/)
              .map((word) => word[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
            size="lg"
            {...(business.logoUrl ? { src: business.logoUrl } : {})}
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl font-bold">{business.name}</h1>
            <p className="opacity-90">{business.category}</p>
          </div>
          {isOwner && (
            <>
              <input
                ref={logoInput}
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label="Choose a store logo"
                onChange={(event) => void changeLogo(event.currentTarget.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={logoBusy}
                onClick={() => logoInput.current?.click()}
                className="shrink-0 border-white/30 bg-white/10 text-white hover:bg-white/20"
              >
                <ImagePlus className="size-4" aria-hidden />
                {logoBusy ? "Saving…" : "Logo"}
              </Button>
            </>
          )}
        </div>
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
            {business.verified ? <VerifiedBadge /> : "Under review"}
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
      {notice && (
        <p role="status" className="mx-4 mt-3 rounded-lg bg-primary/10 p-3 text-sm text-primary">
          {notice}
        </p>
      )}
      <div className="flex items-center justify-between px-4 pb-2 pt-5">
        <h2 className="font-semibold">Products</h2>
        {isOwner && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setProfileOpen(true)}>
              <Pencil className="size-4" aria-hidden />
              Edit listing
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEnquiriesOpen(true)}
            >
              <Inbox className="size-4" aria-hidden />
              Enquiries
            </Button>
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
      <ul className="grid gap-3 p-3 sm:grid-cols-2">
        {business.items.map((item) => (
          <li key={item.id} className="overflow-hidden rounded-2xl border bg-card">
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full object-cover"
              />
            ) : (
              <div className="grid aspect-square place-items-center bg-muted text-muted-foreground">
                <ImagePlus className="size-8" aria-hidden />
                <span className="sr-only">No product picture</span>
              </div>
            )}
            <div className="space-y-3 p-3">
              <div>
                <p className="truncate font-medium">{item.name}</p>
                <p className="text-sm text-muted-foreground">
                  {naira(item.price)} / {item.unit}
                  {!item.inStock && <span className="ml-2 text-destructive">Out of stock</span>}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isOwner ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void toggleItemStock(item)}
                      className="min-h-10 flex-1 rounded-full"
                    >
                      {item.inStock ? "Mark out of stock" : "Restock"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => setEditItem(item)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => setRemoveItem(item)}
                      className="text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!item.inStock}
                      onClick={() => setPick(item)}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-full bg-primary/10 px-3 py-2 text-sm font-semibold text-primary disabled:opacity-50"
                    >
                      <Send className="size-4" aria-hidden />
                      Ask seller
                    </button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!item.inStock}
                      onClick={() =>
                        setCart((current) => ({
                          ...current,
                          [item.id]: Math.min(99, (current[item.id] ?? 0) + 1),
                        }))
                      }
                      className="min-h-10 flex-1 rounded-full"
                    >
                      <Plus className="size-4" aria-hidden />
                      Add to cart
                      {quantityForItem(item.id) ? ` (${quantityForItem(item.id)})` : ""}
                    </Button>
                  </>
                )}
              </div>
              {quantityForItem(item.id) > 0 && !isOwner && (
                <div className="flex items-center justify-center gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Remove one ${item.name} from cart`}
                    onClick={() =>
                      setCart((current) => {
                        const next = {
                          ...current,
                          [item.id]: Math.max(0, (current[item.id] ?? 0) - 1),
                        };
                        return next;
                      })
                    }
                  >
                    <Minus className="size-4" aria-hidden />
                  </Button>
                  <span aria-live="polite" className="min-w-6 text-center font-semibold">
                    {quantityForItem(item.id)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Add one ${item.name} to cart`}
                    onClick={() =>
                      setCart((current) => ({
                        ...current,
                        [item.id]: Math.min(99, (current[item.id] ?? 0) + 1),
                      }))
                    }
                  >
                    <Plus className="size-4" aria-hidden />
                  </Button>
                </div>
              )}
            </div>
          </li>
        ))}
        {business.items.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            {isOwner ? "No products yet. Add your first one." : "No products listed yet."}
          </li>
        )}
      </ul>
      {error && !open && !pick && (
        <p role="alert" className="mx-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {!isOwner && cartItems.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-2xl p-3">
          {ownerId ? (
            <Button
              type="button"
              onClick={() => void sendCart()}
              disabled={sendingCart}
              className="w-full rounded-full shadow-lg"
            >
              <ShoppingCart className="size-4" aria-hidden />
              {sendingCart
                ? "Sending enquiry…"
                : `Send order enquiry · ${cartItems.reduce(
                    (count, item) => count + quantityForItem(item.id),
                    0,
                  )} items · ${naira(cartTotal)}`}
            </Button>
          ) : (
            <Button asChild className="w-full rounded-full shadow-lg">
              <Link to="/welcome">
                <ShoppingCart className="size-4" aria-hidden />
                Sign in to send order enquiry · {naira(cartTotal)}
              </Link>
            </Button>
          )}
          <p className="mt-1 text-center text-xs text-muted-foreground">
            No payment is collected. The seller will confirm availability in chat.
          </p>
        </div>
      )}
      {(business.contactPhone ||
        whatsappContact ||
        (ownerId && businessOwnerId && businessOwnerId !== ownerId) ||
        (!ownerId && !business.contactPhone)) && (
        <div
          className={`fixed inset-x-0 mx-auto max-w-2xl p-3 ${
            !isOwner && cartItems.length > 0 ? "bottom-24" : "bottom-0"
          }`}
        >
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
            <DialogTitle>Add a product</DialogTitle>
            <DialogDescription>Visitors can see the products you add here.</DialogDescription>
          </DialogHeader>
          <form onSubmit={addItem} className="space-y-4">
            <label className="block text-sm font-medium">
              Product name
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
            <label className="block text-sm font-medium">
              Product picture (optional)
              <input
                type="file"
                accept="image/*"
                onChange={(event) => setProductImage(event.currentTarget.files?.[0] ?? null)}
                className="mt-1 block w-full rounded-lg border bg-card px-3 py-3 text-sm"
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                Pictures are reduced to fit this listing.
              </span>
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Saving…" : "Add product"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Seller contact details</DialogTitle>
            <DialogDescription>
              Customers can use this number to call or message you. Leave it empty to hide it.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void saveContact(event)} className="space-y-4">
            <label className="block text-sm font-medium">
              Phone number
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
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit business listing</DialogTitle>
            <DialogDescription>
              Changes are reviewed before the updated listing is shown to customers.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => void saveBusinessProfile(event)}
            className="max-h-[70dvh] space-y-4 overflow-y-auto"
          >
            <label className="block text-sm font-medium">
              Business name
              <input
                required
                maxLength={80}
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Category
              <input
                required
                maxLength={60}
                value={profileCategory}
                onChange={(event) => setProfileCategory(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Ward
              <select
                value={profileWard}
                onChange={(event) => setProfileWard(event.target.value as Ward)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              >
                {WARDS.map((ward) => (
                  <option key={ward} value={ward}>
                    {ward}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Opening hours
              <input
                maxLength={100}
                value={profileHours}
                onChange={(event) => setProfileHours(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              About
              <textarea
                maxLength={500}
                rows={4}
                value={profileAbout}
                onChange={(event) => setProfileAbout(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Saving…" : "Save and send for review"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={enquiriesOpen} onOpenChange={setEnquiriesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Customer enquiries</DialogTitle>
            <DialogDescription>
              Cart requests sent to your business appear here. Reply directly in the customer chat.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60dvh] space-y-3 overflow-y-auto">
            {enquiriesLoading && (
              <p className="text-sm text-muted-foreground">Loading enquiries…</p>
            )}
            {enquiriesError && (
              <p role="alert" className="text-sm text-destructive">
                {enquiriesError}
              </p>
            )}
            {!enquiriesLoading && !enquiriesError && enquiries.length === 0 && (
              <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                No customer enquiries yet. New cart requests will show up here.
              </p>
            )}
            {enquiries.map((enquiry) => (
              <article key={enquiry.id} className="rounded-xl border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{enquiry.senderName}</p>
                  <time className="shrink-0 text-xs text-muted-foreground">
                    {new Date(enquiry.createdAt).toLocaleString()}
                  </time>
                </div>
                <p className="mt-2 line-clamp-5 whitespace-pre-line text-sm text-muted-foreground">
                  {enquiry.text}
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="mt-3 w-full rounded-full"
                  onClick={() => {
                    setEnquiriesOpen(false);
                    void navigate({ to: "/chat/$id", params: { id: enquiry.chatId } });
                  }}
                >
                  <MessageCircle className="size-4" aria-hidden />
                  Reply in chat
                </Button>
              </article>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(editItem)} onOpenChange={(isOpen) => !isOpen && setEditItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit product</DialogTitle>
            <DialogDescription>
              Update the listing and availability customers see.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void saveItem(event)} className="space-y-4">
            <label className="block text-sm font-medium">
              Product name
              <input
                required
                maxLength={100}
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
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
                value={editPrice}
                onChange={(event) => setEditPrice(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Unit
              <input
                required
                maxLength={40}
                value={editUnit}
                onChange={(event) => setEditUnit(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={editInStock}
                onChange={(event) => setEditInStock(event.target.checked)}
                className="size-4 accent-primary"
              />
              Available to customers
            </label>
            <label className="block text-sm font-medium">
              Replace product picture (optional)
              <input
                type="file"
                accept="image/*"
                onChange={(event) => setEditImage(event.currentTarget.files?.[0] ?? null)}
                className="mt-1 block w-full rounded-lg border bg-card px-3 py-3 text-sm"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Saving…" : "Save product"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(removeItem)} onOpenChange={(isOpen) => !isOpen && setRemoveItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove product?</DialogTitle>
            <DialogDescription>
              {removeItem?.name} will be removed from your catalog. This can’t be undone.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setRemoveItem(null)}
              className="flex-1 rounded-full"
            >
              Keep product
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void deleteItem()}
              className="flex-1 rounded-full"
            >
              {busy ? "Removing…" : "Remove"}
            </Button>
          </div>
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

async function prepareCatalogImage(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 12 * 1024 * 1024) throw new Error("Choose an image smaller than 12 MB.");
  const dataUrl = await compressImage(file, 1280, 0.75);
  const image = await fetch(dataUrl).then((response) => response.blob());
  if (image.type !== "image/jpeg") throw new Error("This picture could not be prepared as a JPEG.");
  if (image.size > 2 * 1024 * 1024) {
    throw new Error("This picture is still larger than 2 MB. Choose a smaller image.");
  }
  return image;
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
      if (!recipientId) throw new Error("The business owner hasn't joined Abaji Connect yet.");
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
      setError(reason instanceof Error ? reason.message : "Couldn't send your message.");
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
              Ask seller · {naira(item.price * qty)}
            </button>
          ) : (
            <Button asChild className="w-full rounded-full">
              <Link to="/welcome">Sign in to message this business</Link>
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
