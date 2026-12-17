import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookUser,
  CircleDot,
  Download,
  MapPin,
  MessageCircle,
  Moon,
  ShieldCheck,
  Store,
  Sun,
  UsersRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};
type InstallPlatform = "android" | "ios" | "desktop" | "other";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Abaji Connect — Your community, closer" },
      {
        name: "description",
        content:
          "Meet neighbours, discover local businesses and find trusted professionals across Abaji.",
      },
      { property: "og:title", content: "Abaji Connect" },
      { property: "og:description", content: "Your community, closer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  {
    icon: MessageCircle,
    title: "Conversations that bring us closer",
    text: "Chat with people, groups and community channels, all in one calm, familiar space.",
    to: "/welcome" as const,
    label: "Explore chats",
  },
  {
    icon: Store,
    title: "Shop from around Abaji",
    text: "Browse local sellers, explore their listings and contact them directly.",
    to: "/market" as const,
    label: "Visit the market",
  },
  {
    icon: BookUser,
    title: "Find a helping hand",
    text: "Search local professionals by ward and trade, with contact details at a tap.",
    to: "/directory" as const,
    label: "Browse the directory",
  },
  {
    icon: CircleDot,
    title: "Keep up with your community",
    text: "See timely updates from neighbours and community notices.",
    to: "/updates" as const,
    label: "See updates",
  },
];

const PREVIEW_CHATS = [
  {
    initials: "AK",
    name: "Abaji Community",
    message: "Reminder: clean-up this Saturday",
    time: "9:42",
    tone: "gold",
  },
  {
    initials: "FM",
    name: "Fatima Musa",
    message: "The tomatoes are fresh today 🍅",
    time: "9:18",
    tone: "blue",
  },
  {
    initials: "YW",
    name: "Yaba Ward Updates",
    message: "New notice from your ward",
    time: "Yesterday",
    tone: "slate",
  },
];

function ProductPreview() {
  return (
    <div className="landing-3d-scene relative mx-auto w-full min-w-0 max-w-[470px] px-3 py-8 sm:px-8">
      <div aria-hidden className="absolute inset-8 rounded-full bg-accent/20 blur-3xl" />
      <div className="landing-3d-device">
        <div className="relative overflow-hidden rounded-[2rem] border border-white/60 bg-card shadow-[0_35px_90px_-35px_rgba(27,54,104,0.42)]">
          <div className="flex items-center justify-between bg-header px-5 py-5 text-header-foreground">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-header-foreground/15 text-header-foreground">
                <MessageCircle className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-display font-bold">Abaji Connect</p>
                <p className="text-xs text-header-foreground/70">Your neighbourhood, together</p>
              </div>
            </div>
            <span className="rounded-full border border-header-foreground/20 px-3 py-1 text-xs text-header-foreground/90">
              Abaji, FCT
            </span>
          </div>
          <div className="border-b border-border bg-background px-5 py-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Community updates</h2>
              <span className="text-xs font-semibold text-primary">View all</span>
            </div>
            <div className="flex justify-between gap-3">
              {[
                ["You", "bg-muted text-muted-foreground"],
                ["Abaji", "bg-primary text-primary-foreground"],
                ["Market", "bg-accent text-accent-foreground"],
                ["Yaba", "bg-secondary text-secondary-foreground"],
              ].map(([label, color]) => (
                <div key={label} className="flex min-w-0 flex-col items-center gap-2">
                  <span
                    className={`grid size-12 place-items-center rounded-full ring-2 ring-accent ring-offset-2 ring-offset-background ${color}`}
                  >
                    {label === "You" ? (
                      <UsersRound className="size-5" aria-hidden />
                    ) : (
                      <MapPin className="size-5" aria-hidden />
                    )}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="px-5 pb-2 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Recent conversations</h2>
              <span className="text-xs text-muted-foreground">Today</span>
            </div>
            <ul className="divide-y divide-border">
              {PREVIEW_CHATS.map((chat) => (
                <li key={chat.name} className="flex items-center gap-3 py-4">
                  <span
                    className={`grid size-12 shrink-0 place-items-center rounded-full font-semibold ${
                      chat.tone === "gold"
                        ? "bg-accent/40 text-accent-foreground"
                        : chat.tone === "blue"
                          ? "bg-primary/10 text-primary"
                          : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {chat.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{chat.name}</p>
                    <p className="truncate text-sm text-muted-foreground">{chat.message}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{chat.time}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex items-center justify-around border-t border-border bg-muted/50 px-3 py-3 text-xs font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5 text-primary">
              <MessageCircle className="size-4" aria-hidden /> Chats
            </span>
            <span className="flex items-center gap-1.5">
              <Store className="size-4" aria-hidden /> Market
            </span>
            <span className="flex items-center gap-1.5">
              <BookUser className="size-4" aria-hidden /> Directory
            </span>
          </div>
        </div>
      </div>
      <div className="landing-3d-float landing-3d-float-a absolute -left-2 top-20 hidden items-center gap-2 rounded-2xl border border-border/70 bg-card px-4 py-3 text-sm font-semibold shadow-xl sm:flex">
        <MapPin className="size-5 text-primary" aria-hidden />
        Around Abaji
      </div>
      <div className="landing-3d-float landing-3d-float-b absolute -right-2 bottom-20 hidden items-center gap-2 rounded-2xl border border-border/70 bg-card px-4 py-3 text-sm font-semibold shadow-xl sm:flex">
        <ShieldCheck className="size-5 text-accent" aria-hidden />
        Made for Abaji
      </div>
    </div>
  );
}

function Landing() {
  const account = useAccount();
  const [dark, setDark] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installMessage, setInstallMessage] = useState("");
  const [installPlatform, setInstallPlatform] = useState<InstallPlatform>("other");
  const signedIn = Boolean(account && account.name);
  const cta = signedIn
    ? { to: "/chats" as const, label: "Open my chats" }
    : { to: "/welcome" as const, label: "Join Abaji Connect" };

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));

    const userAgent = navigator.userAgent.toLowerCase();
    const isAppleMobile =
      /iphone|ipad|ipod/.test(userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setInstallPlatform(
      isAppleMobile
        ? "ios"
        : /android/.test(userAgent)
          ? "android"
          : /windows|macintosh|linux|x11/.test(userAgent)
            ? "desktop"
            : "other",
    );

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setInstallMessage("Abaji Connect has been added to your device.");
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const installApp = async () => {
    if (!installPrompt) {
      setInstallMessage(
        installPlatform === "ios"
          ? "In Safari, tap Share, then Add to Home Screen."
          : installPlatform === "android"
            ? "In Chrome, open the menu and choose Install app or Add to Home screen."
            : "In Chrome or Edge, select the install icon in the address bar or choose Install Abaji Connect from the browser menu.",
      );
      document.getElementById("install-guide")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallMessage(
        choice.outcome === "accepted"
          ? "Abaji Connect is being added to your device."
          : "Install was canceled. You can try again whenever you are ready.",
      );
      setInstallPrompt(null);
    } catch {
      setInstallMessage(
        `Your browser couldn't open the install prompt. ${
          installPlatform === "ios"
            ? "In Safari, tap Share, then Add to Home Screen."
            : installPlatform === "android"
              ? "In Chrome, open the menu and choose Install app or Add to Home screen."
              : "In Chrome or Edge, choose Install Abaji Connect from the browser menu."
        }`,
      );
    }
  };

  const installButton = (className: string) => (
    <button type="button" onClick={installApp} aria-controls="install-guide" className={className}>
      <Download className="size-4" aria-hidden />
      Install app
    </button>
  );

  const toggleColorMode = () => {
    const nextDark = !dark;
    document.documentElement.classList.toggle("dark", nextDark);
    localStorage.setItem("abaji.theme", nextDark ? "dark" : "light");
    setDark(nextDark);
  };

  return (
    <div className="min-h-dvh overflow-x-hidden bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-3">
            <img
              src="/favicon.svg"
              alt=""
              width={40}
              height={40}
              className="size-10 rounded-2xl shadow-sm"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-primary">
              Abaji Connect
            </span>
          </Link>
          <nav aria-label="Public navigation" className="hidden items-center gap-7 md:flex">
            <Link
              to="/directory"
              className="text-sm font-medium text-muted-foreground transition hover:text-primary"
            >
              Directory
            </Link>
            <Link
              to="/market"
              className="text-sm font-medium text-muted-foreground transition hover:text-primary"
            >
              Local market
            </Link>
            <Link
              to="/updates"
              className="text-sm font-medium text-muted-foreground transition hover:text-primary"
            >
              Community updates
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            {installButton(
              "hidden min-h-10 items-center gap-2 rounded-full border border-primary/20 bg-card px-4 text-sm font-semibold text-primary transition hover:border-primary/40 hover:bg-primary/5 sm:inline-flex",
            )}
            <button
              type="button"
              onClick={toggleColorMode}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={dark}
              className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-card/80 text-foreground transition hover:border-primary/40 hover:bg-card"
            >
              {dark ? (
                <Sun className="size-4" aria-hidden />
              ) : (
                <Moon className="size-4" aria-hidden />
              )}
            </button>
            {!signedIn && (
              <Link
                to={cta.to}
                className="hidden rounded-full px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5 sm:inline-flex"
              >
                Sign in
              </Link>
            )}
            <Link
              to={cta.to}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:px-5"
            >
              {signedIn ? "Open app" : "Get started"}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative isolate mx-auto grid grid-cols-1 max-w-7xl items-center gap-2 px-5 pb-16 pt-8 sm:px-8 md:min-h-[650px] md:grid-cols-[1.05fr_0.95fr] md:gap-6 md:pb-20 md:pt-10">
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 -z-10 h-[560px] bg-[radial-gradient(ellipse_at_18%_22%,color-mix(in_oklab,var(--primary)_12%,transparent),transparent_55%),radial-gradient(ellipse_at_90%_35%,color-mix(in_oklab,var(--accent)_18%,transparent),transparent_38%)]"
          />
          <div className="min-w-0 max-w-2xl py-8 text-center md:text-left">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card/80 px-4 py-2 text-sm font-semibold text-primary shadow-sm md:mx-0">
              <span className="size-2 rounded-full bg-primary" aria-hidden />
              Made for Abaji and its wards
            </p>
            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-foreground sm:text-5xl md:text-6xl lg:text-7xl">
              Your people.
              <span className="block text-primary">Your place. Connected.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg md:mx-0">
              Talk with neighbours, find trusted local services, shop nearby and stay close to what
              is happening in your community — all in one welcoming place.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:justify-start">
              <Link
                to={cta.to}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 font-semibold text-primary-foreground shadow-elegant transition hover:-translate-y-0.5 hover:bg-primary/90"
              >
                {cta.label}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              {installButton(
                "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-primary/20 bg-card/80 px-7 font-semibold text-primary transition hover:border-primary/40 hover:bg-card",
              )}
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground md:justify-start">
              <span className="inline-flex items-center gap-2">
                <span className="size-2 rounded-full bg-primary" />
                Built for local life
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-2 rounded-full bg-[#e6b645]" />
                Sign in with email
              </span>
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" aria-hidden />
                Your community, at a glance
              </span>
            </div>
          </div>
          <ProductPreview />
        </section>

        <section className="border-y border-border bg-card/70">
          <div className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:grid-cols-3 sm:px-8">
            {[
              ["Talk", "People, groups and local channels"],
              ["Discover", "Shops, services and skilled neighbours"],
              ["Belong", "Updates and opportunities around Abaji"],
            ].map(([title, detail], index) => (
              <div
                key={title}
                className="flex items-center justify-center gap-3 py-2 sm:justify-start"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent/35 text-primary">
                  {index === 0 ? (
                    <MessageCircle className="size-5" aria-hidden />
                  ) : index === 1 ? (
                    <Store className="size-5" aria-hidden />
                  ) : (
                    <UsersRound className="size-5" aria-hidden />
                  )}
                </span>
                <span>
                  <span className="block font-display font-bold">{title}</span>
                  <span className="text-sm text-muted-foreground">{detail}</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section id="features" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-primary">
              One neighbourhood, many ways to connect
            </p>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              A little closer to home.
            </h2>
            <p className="mt-4 leading-7 text-muted-foreground">
              The everyday tools your community needs, thoughtfully brought together.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text, to, label }) => (
              <article
                key={title}
                className="group flex flex-col rounded-3xl border border-border/80 bg-card p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/10 transition group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 font-display text-lg font-bold">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{text}</p>
                <Link
                  to={to}
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary"
                >
                  {label}
                  <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden />
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section
          id="install-guide"
          className="scroll-mt-24 bg-header px-5 py-16 text-header-foreground sm:px-8 sm:py-20"
        >
          <div
            id="install"
            className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1fr_0.85fr] md:items-center"
          >
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-accent">
                Take your community with you
              </p>
              <h2 className="mt-3 max-w-xl font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
                Abaji Connect, right on your home screen.
              </h2>
              <p className="mt-5 max-w-xl leading-7 text-header-foreground/75">
                Add Abaji Connect to your home screen or desktop from your browser. It works on
                Android, iPhone, iPad and computers—no app-store account or separate APK download is
                needed.
              </p>
              <div className="mt-7">
                {installButton(
                  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-header-foreground px-7 font-semibold text-header transition hover:bg-header-foreground/90",
                )}
              </div>
              <p className="mt-4 max-w-xl text-sm text-header-foreground/70" aria-live="polite">
                {installMessage}
              </p>
            </div>
            <div className="rounded-3xl border border-header-foreground/15 bg-header-foreground/10 p-6 sm:p-8">
              <h3 className="font-display text-xl font-bold">Install in a few taps</h3>
              <ol className="mt-5 space-y-4 text-sm leading-6 text-white/80">
                <li className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-header-foreground/15 font-bold text-header-foreground">
                    1
                  </span>
                  Open this page in your phone’s browser.
                </li>
                <li className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-header-foreground/15 font-bold text-header-foreground">
                    2
                  </span>
                  {installPlatform === "ios"
                    ? "In Safari, tap Share, then Add to Home Screen."
                    : installPlatform === "android"
                      ? "In Chrome, open the menu and choose Install app or Add to Home screen."
                      : installPlatform === "desktop"
                        ? "In Chrome or Edge, select the install icon in the address bar or choose Install Abaji Connect from the browser menu."
                        : "In a supported browser, open the menu and choose Install app or Add to Home screen."}
                </li>
                <li className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-header-foreground/15 font-bold text-header-foreground">
                    3
                  </span>
                  Open Abaji Connect from your home screen.
                </li>
              </ol>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/70 bg-header text-header-foreground">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Link to="/" className="flex items-center gap-3">
            <img src="/favicon.svg" alt="" width={36} height={36} className="size-9 rounded-xl" />
            <span>
              <span className="block font-display font-bold">Abaji Connect</span>
              <span className="text-xs text-header-foreground/65">Together, around here.</span>
            </span>
          </Link>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-header-foreground/75"
          >
            <Link to="/market" className="hover:text-header-foreground">
              Market
            </Link>
            <Link to="/directory" className="hover:text-header-foreground">
              Directory
            </Link>
            <Link to="/updates" className="hover:text-header-foreground">
              Updates
            </Link>
            <Link to="/welcome" className="hover:text-header-foreground">
              Sign in
            </Link>
          </nav>
          <p className="text-xs text-header-foreground/60">© Abaji Connect · Abaji, FCT</p>
        </div>
      </footer>
    </div>
  );
}
