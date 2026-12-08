import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import type { Session } from "@supabase/supabase-js";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Admin — TourGuide AI" },
      { name: "description", content: "Internal admin console to manage tourism locations, descriptions and media for the TourGuide AI app." },
      { property: "og:title", content: "Admin — TourGuide AI" },
      { property: "og:description", content: "Internal admin console to manage tourism locations for TourGuide AI." },
      { name: "robots", content: "noindex" },
    ],
    links: [
      { rel: "canonical", href: "https://tounisia-guide-ai.lovable.app/admin" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const onSubmit = async (e: React.FormEvent, mode: "signin" | "signup") => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/admin" },
        });
        if (error) throw error;
        toast.success("Check your inbox to confirm your account.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <div className="mx-auto max-w-md px-5 py-6">
        <div className="rounded-3xl bg-card p-6 shadow-soft">
          <h1 className="font-display text-2xl font-semibold">{t("admin")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("signIn")}</p>
          <form className="mt-5 space-y-3" onSubmit={(e) => onSubmit(e, "signin")}>
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder={t("email")}
              className="w-full rounded-2xl border border-border bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <input
              type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={t("password")} minLength={6}
              className="w-full rounded-2xl border border-border bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy}
                className="flex-1 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">
                {t("signIn")}
              </button>
              <button type="button" disabled={busy} onClick={(e) => onSubmit(e as unknown as React.FormEvent, "signup")}
                className="flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm">
                Sign up
              </button>
            </div>
          </form>
          <p className="mt-4 text-xs text-muted-foreground">
            After signing up, grant yourself the <code>admin</code> role in the backend to manage locations.
          </p>
          <Link to="/" className="mt-3 inline-block text-xs text-primary underline-offset-2 hover:underline">← Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-5 py-6">
      <div className="rounded-3xl bg-card p-6 shadow-soft">
        <h1 className="font-display text-2xl font-semibold">{t("admin")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{session.user.email}</p>
        <div className="mt-5 space-y-3 text-sm">
          <p>You're signed in. Location CRUD UI is coming in the next iteration — for now you can manage data directly in the backend dashboard.</p>
        </div>
        <button onClick={() => supabase.auth.signOut()}
          className="mt-5 rounded-full border border-border bg-background px-4 py-2 text-sm">
          {t("signOut")}
        </button>
      </div>
    </div>
  );
}
