import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { useSettings } from "@/lib/queries";
import { applyThemeColors, THEME_CACHE_KEY } from "@/lib/themes";
import { oklchToHex, isOklchString } from "@/lib/color-utils";
import { applyFonts, applyHeadingScale, FONT_CACHE_KEY, FONT_OPTIONS } from "@/lib/fonts";

// Inline boot-script: sætter cachede tema-farver som CSS-variabler FØR første
// paint, så standardtemaet ikke blinker, før det aktive tema er hentet fra
// Supabase. Mappingen er identisk med applyThemeColors i src/lib/themes.ts.
const THEME_BOOT_SCRIPT = `
(function () {
  try {
    var raw = localStorage.getItem("${THEME_CACHE_KEY}");
    if (!raw) return;
    var c = JSON.parse(raw);
    if (!c || !c.background) return;
    var s = document.documentElement.style;
    function set(k, v) { if (v) s.setProperty(k, v); }
    set("--background", c.background);
    set("--foreground", c.foreground);
    set("--card", c.card);
    set("--card-foreground", c.foreground);
    set("--popover", c.card);
    set("--popover-foreground", c.foreground);
    set("--primary", c.primary);
    set("--primary-foreground", c.primaryForeground);
    set("--secondary", c.accent);
    set("--secondary-foreground", c.accentForeground);
    set("--muted", c.muted);
    set("--muted-foreground", c.mutedForeground);
    set("--accent", c.accent);
    set("--accent-foreground", c.accentForeground);
    set("--destructive", c.destructive);
    set("--destructive-foreground", c.destructiveForeground);
    set("--border", c.border);
    set("--input", c.muted);
    set("--ring", c.primary);
  } catch (e) {}
  try {
    var f = JSON.parse(localStorage.getItem("${FONT_CACHE_KEY}") || "null");
    if (f && f.heading) {
      var st = document.documentElement.style;
      st.setProperty("--font-heading", f.heading);
      st.setProperty("--font-title", f.title || f.heading);
      if (f.main) st.setProperty("--heading-scale-main", String(f.main / 100));
      if (f.sub) st.setProperty("--heading-scale-sub", String(f.sub / 100));
      if (f.small) st.setProperty("--heading-scale-small", String(f.small / 100));
      if (f.href) {
        var l = document.createElement("link");
        l.id = "app-fonts"; l.rel = "stylesheet"; l.href = f.href;
        document.head.appendChild(l);
      }
    }
  } catch (e) {}
})();
`;

// Sikkerhedsnet mod "hvid side" i den installerede app: hvis appen ikke har
// startet inden for 10 sek. (fx fordi en gammel/ikke-indlæst JS-fil blev brugt
// efter en ny udgivelse, eller netværket ikke var klart ved opstart), genindlæses
// siden automatisk — højst én gang pr. 30 sek., så der ikke opstår en løkke.
const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=Inter:wght@400;500;600&display=swap";

const BOOT_WATCHDOG_SCRIPT = `
(function () {
  var errors = [];
  function note(m) { try { errors.push(String(m).slice(0, 300)); } catch (e) {} }
  try {
    // Skrifttyperne indsættes her i stedet for som <link> i <head>: et <link> til
    // en ekstern server blokerer første visning, og hænger hvis netværket ikke er
    // vågnet endnu (fx efter lang tids inaktivitet).
    var fl = document.createElement("link");
    fl.rel = "stylesheet";
    fl.href = "${GOOGLE_FONTS_HREF}";
    document.head.appendChild(fl);
  } catch (e) {}
  try {
    // Fang fejl, så de kan vises, hvis appen ikke starter (resource-fejl bobler ikke, derfor capture)
    window.addEventListener("error", function (e) {
      var t = e && e.target;
      if (t && t !== window && (t.src || t.href)) note("kunne ikke hente " + (t.src || t.href));
      else note((e && e.message) || "ukendt scriptfejl");
    }, true);
    window.addEventListener("unhandledrejection", function (e) {
      note("promise: " + ((e && e.reason && e.reason.message) || (e && e.reason)));
    });
    var KEY = "boot-reload-at";
    function reloadOnce() {
      if (window.__appReady) return;
      var last = 0;
      try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch (e) {}
      if (Date.now() - last < 30000) return;
      try { sessionStorage.setItem(KEY, String(Date.now())); } catch (e) {}
      location.reload();
    }
    function showOverlay() {
      if (window.__appReady || document.getElementById("boot-overlay")) return;
      var d = document.createElement("div");
      d.id = "boot-overlay";
      d.style.cssText = "position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;background:#f5f5ee;color:#222;font:15px/1.4 system-ui,sans-serif;text-align:center";
      var p = document.createElement("p");
      p.textContent = "Appen starter ikke som den skal \\u2013 pr\\u00F8ver igen\\u2026";
      var b = document.createElement("button");
      b.textContent = "Genindl\\u00E6s nu";
      b.style.cssText = "padding:8px 16px;border-radius:6px;border:1px solid #bbb;background:#fff;font:inherit";
      b.onclick = function () { location.reload(); };
      var s = document.createElement("small");
      s.style.cssText = "color:#666;max-width:28rem;word-break:break-word";
      s.textContent = errors.length ? errors.join(" | ") : "Ingen fejl fanget \\u2013 appens kode er m\\u00E5ske ikke blevet hentet eller k\\u00F8rt.";
      d.appendChild(p); d.appendChild(b); d.appendChild(s);
      (document.body || document.documentElement).appendChild(d);
    }
    window.addEventListener("vite:preloadError", function (e) { e.preventDefault(); note("kunne ikke hente en appfil (ny version?)"); reloadOnce(); });
    window.addEventListener("pageshow", function (e) { if (e.persisted) location.reload(); });
    setTimeout(showOverlay, 4000);
    setTimeout(reloadOnce, 9000);
  } catch (e) {}
})();
`;

/** Markerer at appen er startet, så sikkerhedsnettet ovenfor ikke genindlæser. */
function useMarkAppReady() {
  useEffect(() => {
    (window as unknown as { __appReady?: boolean }).__appReady = true;
    document.getElementById("boot-overlay")?.remove();
  }, []);
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-serif text-7xl text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Siden findes ikke</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Siden er flyttet eller findes ikke længere.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Til forsiden
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  useMarkAppReady();
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-serif text-2xl text-foreground">Siden kunne ikke indlæses</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Prøv igen
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Til forsiden
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Astons Køkken" },
      { name: "description", content: "Opskrifter, indkøbsliste og ugeplan for husstanden." },
      // Statisk fallback — ThemeLoader opdaterer den til temaets baggrund
      { name: "theme-color", content: "#faf6ef" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Astons Køkken" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // Google Fonts-stylesheet indsættes af BOOT_WATCHDOG_SCRIPT (ikke-blokerende)
      { rel: "icon", type: "image/png", sizes: "96x96", href: "/favicon-96x96.png?v=4" },
      { rel: "icon", type: "image/x-icon", href: "/favicon.ico?v=4" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png?v=4" },
      // Manifestet genereres dynamisk, så app-navnet fra admin bruges
      { rel: "manifest", href: "/site.webmanifest?v=4" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="da">
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BOOT_WATCHDOG_SCRIPT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function colorToHex(value: string): string {
  if (isOklchString(value)) return oklchToHex(value);
  return value;
}

/** Anvender det aktive tema og app-navnet, når indstillingerne er hentet. */
function ThemeLoader() {
  const { data } = useSettings();

  useEffect(() => {
    if (!data) return;
    const active = data.themes.find((t) => t.id === data.activeThemeId) ?? data.themes[0];
    if (active) {
      applyThemeColors(active.colors);
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", colorToHex(active.colors.background));
      try {
        localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(active.colors));
      } catch {
        // localStorage utilgængelig (fx privat browsing) — ignorér
      }
    }
    document
      .querySelector('meta[name="apple-mobile-web-app-title"]')
      ?.setAttribute("content", data.appName);

    applyFonts(data.headingFont, data.titleFont);
    applyHeadingScale(data.headingScale.main, data.headingScale.sub, data.headingScale.small);
    try {
      const stack = (k: string) => FONT_OPTIONS.find((o) => o.key === k)?.stack;
      localStorage.setItem(
        FONT_CACHE_KEY,
        JSON.stringify({
          heading: stack(data.headingFont),
          title: stack(data.titleFont),
          href: document.getElementById("app-fonts")?.getAttribute("href") ?? null,
          main: data.headingScale.main,
          sub: data.headingScale.sub,
          small: data.headingScale.small,
        }),
      );
    } catch {
      // ignorér
    }
  }, [data]);

  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useMarkAppReady();
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeLoader />
      <Outlet />
      <Toaster richColors position="top-center" />
    </QueryClientProvider>
  );
}
