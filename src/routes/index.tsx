import { createFileRoute, Link } from "@tanstack/react-router";
import { BookUser, CircleDot, Mail, Store, WifiOff } from "lucide-react";
import { useAccount } from "@/lib/account";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Abaji Connect — Chat, trade and stay informed in Abaji" },
      {
        name: "description",
        content:
          "The community messaging app for Abaji: chat with neighbours, order from local traders and find trusted artisans — even on weak networks.",
      },
      { property: "og:title", content: "Abaji Connect" },
      { property: "og:description", content: "Chat, trade and stay informed in Abaji." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  {
    icon: WifiOff,
    title: "Keep your work on this device",
    text: "Chats, photos and listings you create are saved in this browser, even when offline.",
  },
  {
    icon: Store,
    title: "Build a local market",
    text: "Create a business listing, add catalog items and save product enquiries.",
  },
  {
    icon: BookUser,
    title: "Create a directory",
    text: "Add local professional listings and filter them by ward.",
  },
  {
    icon: CircleDot,
    title: "Share updates",
    text: "Write status updates that disappear from your list after 24 hours.",
  },
  {
    icon: Mail,
    title: "Sign up with email",
    text: "No phone number or confirmation email needed. Use an email and password.",
  },
];

function Phone3D() {
  return (
    <div className="scene3d mx-auto" aria-hidden>
      <div className="phone3d">
        <div className="phone3d-back" />
        <div className="phone3d-side" />
        <div className="phone3d-face">
          <div className="flex h-10 items-center bg-header px-3 text-sm font-bold text-header-foreground">
            Abaji Connect
          </div>
          <div className="flex flex-1 flex-col justify-center gap-3 bg-chat p-4 text-center text-xs">
            <p className="font-display text-lg font-bold text-foreground">
              Your community workspace
            </p>
            <div className="grid grid-cols-2 gap-2 text-left">
              {["Chats", "Updates", "Market", "Directory"].map((item) => (
                <div
                  key={item}
                  className="rounded-lg bg-card p-3 font-semibold text-foreground shadow-xs"
                >
                  {item}
                </div>
              ))}
            </div>
            <p className="text-muted-foreground">Saved on this device</p>
          </div>
        </div>
      </div>
      <div className="float3d float3d-a">
        <Store className="size-5" /> Local market
      </div>
      <div className="float3d float3d-b">Community</div>
      <div className="float3d float3d-c">
        <WifiOff className="size-4" /> Offline-ready
      </div>
    </div>
  );
}

function Landing() {
  const acc = useAccount();
  const cta = acc
    ? { to: "/chats" as const, label: "Open my chats" }
    : { to: "/welcome" as const, label: "Get started — it's free" };
  return (
    <div className="min-h-dvh overflow-x-hidden bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <span className="flex items-center gap-2 font-display text-lg font-bold">
          <img src="/favicon.svg" alt="" width={36} height={36} className="size-9 rounded-xl" />{" "}
          Abaji Connect
        </span>
        <Link
          to={cta.to}
          className="rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10"
        >
          {acc ? "Open app" : "Sign in"}
        </Link>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 md:grid-cols-2 md:pt-12">
        <div className="text-center md:text-left">
          <p className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            Made for Abaji, FCT
          </p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-tight md:text-6xl">
            Your whole community, in one chat.
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">
            Build a community workspace for conversations, business listings, updates and local
            professionals. Your data stays in this browser until shared services are connected.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center md:justify-start">
            <Link
              to={cta.to}
              className="rounded-full bg-primary px-7 py-3.5 font-semibold text-primary-foreground shadow-elegant hover:bg-primary/90"
            >
              {cta.label}
            </Link>
            <a
              href="#features"
              className="rounded-full px-7 py-3.5 font-semibold text-primary hover:bg-primary/10"
            >
              See features
            </a>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Add it to your home screen from your browser menu to use it like an app.
          </p>
        </div>
        <Phone3D />
      </section>

      <section id="features" className="bg-muted/50 py-16">
        <div className="mx-auto grid max-w-6xl gap-5 px-5 sm:grid-cols-2 lg:grid-cols-5">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-2xl bg-card p-6 shadow-xs">
              <span className="grid size-11 place-items-center rounded-xl bg-primary/15 text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <h2 className="mt-4 font-semibold">{title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="py-8 text-center text-xs text-muted-foreground">
        © Abaji Connect · Abaji, Federal Capital Territory
      </footer>
    </div>
  );
}
