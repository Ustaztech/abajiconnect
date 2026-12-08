import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Abaji Connect" },
      { name: "description", content: "Sign in to Abaji Connect with your email and password." },
      { property: "og:title", content: "Sign in to Abaji Connect" },
      { property: "og:description", content: "Access your Abaji Connect account with your email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <img src="/favicon.svg" alt="" className="size-24" />
      <h1 className="font-display text-2xl font-bold">Sign in to Abaji Connect</h1>
      <Button asChild className="w-full rounded-full" size="lg">
        <Link to="/welcome">Continue with email and password</Link>
      </Button>
      <Link to="/">Back to home</Link>
    </main>
  ),
});
