import { LANGUAGES, useI18n, type Lang } from "@/lib/i18n";

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useI18n();
  if (compact) {
    return (
      <select
        aria-label="Language"
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        className="rounded-full border border-border bg-card px-3 py-1.5 text-sm shadow-soft focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.flag} {l.label}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-2">
      {LANGUAGES.map((l) => {
        const active = l.code === lang;
        return (
          <button
            key={l.code}
            type="button"
            onClick={() => setLang(l.code)}
            className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-3 py-3 text-sm transition ${
              active
                ? "border-primary bg-primary/10 text-foreground shadow-warm"
                : "border-border bg-card hover:border-accent"
            }`}
          >
            <span className="text-2xl">{l.flag}</span>
            <span className="font-medium">{l.label}</span>
          </button>
        );
      })}
    </div>
  );
}
