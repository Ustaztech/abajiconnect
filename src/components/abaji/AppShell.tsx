import { Link } from "@tanstack/react-router";
import {
  BookUser,
  CircleDot,
  Menu,
  MessageCircle,
  Shield,
  Store,
  UserRound,
  WifiOff,
} from "lucide-react";
import type { ReactNode } from "react";
import { useAdminManagementAccess } from "@/lib/admin-visibility";
import { useOnline } from "@/lib/use-online";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const NAV = [
  { to: "/chats", label: "Chats", icon: MessageCircle },
  { to: "/updates", label: "Status", icon: CircleDot },
  { to: "/market", label: "Market", icon: Store },
  { to: "/directory", label: "Directory", icon: BookUser },
  { to: "/profile", label: "Profile", icon: UserRound },
  { to: "/admin", label: "Community tools", icon: Shield },
] as const;

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2 bg-warning px-4 py-2 text-sm font-medium text-warning-foreground"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden />
      No internet connection. New messages will stay on this device and send when you're connected
      again.
    </div>
  );
}

function NavigationLinks({ mobile = false }: { mobile?: boolean }) {
  const canManageAdminPanel = useAdminManagementAccess();
  const visibleNav = NAV.filter(({ to }) => to !== "/admin" || canManageAdminPanel);
  return (
    <ul className="space-y-1">
      {visibleNav.map(({ to, label, icon: Icon }) => {
        const link = (
          <Link
            to={to}
            activeOptions={{ exact: to === "/chats" }}
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[status=active]:bg-primary/10 data-[status=active]:text-primary"
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            {label}
          </Link>
        );
        return <li key={to}>{mobile ? <SheetClose asChild>{link}</SheetClose> : link}</li>;
      })}
    </ul>
  );
}

export function DesktopSidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r bg-card p-4 md:flex">
      <Link to="/chats" className="mb-8 flex items-center gap-3 px-2 py-3">
        <span className="grid size-10 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <MessageCircle className="size-5" aria-hidden />
        </span>
        <span className="font-display text-lg font-bold tracking-tight">Abaji Connect</span>
      </Link>
      <nav aria-label="Main navigation" className="flex-1">
        <NavigationLinks />
      </nav>
    </aside>
  );
}

export function MobileNavigationButton() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Open navigation">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72">
        <SheetHeader className="mb-6 text-left">
          <SheetTitle className="font-display">Abaji Connect</SheetTitle>
        </SheetHeader>
        <nav aria-label="Main navigation">
          <NavigationLinks mobile />
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function Avatar({
  initials,
  online,
  size = "md",
  src,
}: {
  initials: string;
  online?: boolean;
  size?: "md" | "lg" | "xl";
  src?: string;
}) {
  const s =
    size === "xl" ? "size-24 text-3xl" : size === "lg" ? "size-16 text-xl" : "size-12 text-base";
  return (
    <div className="relative shrink-0">
      <div
        className={`${s} relative grid place-items-center overflow-hidden rounded-full bg-primary/15 font-semibold text-primary`}
        aria-hidden
      >
        {initials}
        {src && (
          <img
            src={src}
            alt=""
            onError={(event) => event.currentTarget.remove()}
            className="absolute inset-0 size-full object-cover"
          />
        )}
      </div>
      {online && (
        <span
          className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-background bg-online"
          aria-label="Online"
        />
      )}
    </div>
  );
}

export function AppShell({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-screen-xl bg-background md:border-x">
      <DesktopSidebar />
      <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col bg-background md:min-w-0 md:flex-1">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-header pt-[env(safe-area-inset-top)] text-header-foreground shadow-sm">
          <div className="flex h-16 items-center gap-2 px-3 sm:px-5">
            <div className="md:hidden">
              <MobileNavigationButton />
            </div>
            <h1 className="min-w-0 flex-1 truncate font-display text-xl font-bold tracking-tight">
              {title}
            </h1>
            {action}
          </div>
          <OfflineBanner />
        </header>
        <main className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
          {children}
        </main>
        <nav
          aria-label="Bottom navigation"
          className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-screen-xl border-t border-border/80 bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-20px_rgba(20,40,80,0.5)] backdrop-blur md:hidden"
        >
          <ul className="mx-auto grid max-w-2xl grid-cols-5">
            {NAV.filter(({ to }) => to !== "/admin").map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to}
                  activeOptions={{ exact: to === "/chats" }}
                  className="group flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-muted-foreground transition-colors data-[status=active]:text-primary"
                >
                  <span className="grid size-8 place-items-center rounded-full transition-colors group-data-[status=active]:bg-primary/10">
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
