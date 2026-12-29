import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/useAuth";
import { Brand } from "../../components/Brand";
import { Dialog } from "../../components/ui/Dialog";
import { Icon } from "../../components/ui/Icon";
import { LiquidGlass } from "../../components/ui/LiquidGlass";
import { Link, UNLOCK } from "../../navigation/path";
import { useAppearance } from "../../theme/appearanceContext";
import { DocsPage } from "./Docs";
import { ARTICLES, findArticle } from "./docs/articles";
import { HowItWorksPage } from "./HowItWorks";
import { LandingPage } from "./Landing";
import { SecurityModelPage } from "./SecurityModel";
import { SupportPage } from "./Support";

const LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/security", label: "Security" },
  { href: "/docs", label: "Docs" },
  { href: "/support", label: "Support" },
];

function titleFor(path: string): string {
  if (path === "/") {
    return "Vault: a secrets manager you host yourself";
  }
  const article = path.startsWith("/docs/") ? findArticle(path.slice(6)) : undefined;
  const name = article?.title ?? LINKS.find((link) => link.href === path)?.label ?? "Page not found";
  return `${name} | Vault`;
}

export function PublicSite({ path }: { path: string }) {
  const { session } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const firstView = useRef(true);

  useLayoutEffect(() => {
    const target = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
    if (target) {
      target.scrollIntoView();
    } else {
      scrollRef.current?.scrollTo(0, (window.history.state as { scroll?: number } | null)?.scroll ?? 0);
    }
  }, [path]);

  useEffect(() => {
    document.title = titleFor(path);
    // Tell screen readers that a new page opened, but leave focus alone on arrival.
    if (!firstView.current) {
      mainRef.current?.focus({ preventScroll: true });
    }
    firstView.current = false;
    return () => {
      document.title = "Vault";
    };
  }, [path]);

  return (
    <div ref={scrollRef} id="public-scroll" className="scroll relative h-dvh overflow-x-hidden">
      <a href="#content" className="btn btn-primary fixed left-4 top-4 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <Header path={path} unlocked={session !== null} />
      <main ref={mainRef} id="content" tabIndex={-1} className="mx-auto max-w-6xl px-5 outline-none md:px-8">
        <Page path={path} unlocked={session !== null} />
      </main>
      <Footer />
    </div>
  );
}

function Page({ path, unlocked }: { path: string; unlocked: boolean }) {
  switch (path) {
    case "/":
      return <LandingPage unlocked={unlocked} />;
    case "/how-it-works":
      return <HowItWorksPage />;
    case "/security":
      return <SecurityModelPage />;
    case "/support":
      return <SupportPage />;
    case "/docs":
      return <DocsPage />;
    default: {
      const article = path.startsWith("/docs/") ? findArticle(path.slice(6)) : undefined;
      return article ? <DocsPage article={article} /> : <NotFound />;
    }
  }
}

function Header({ path, unlocked }: { path: string; unlocked: boolean }) {
  const { mode, update } = useAppearance();
  const [menuOpen, setMenuOpen] = useState(false);
  const isCurrent = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <header className="sticky top-3 z-30 mx-auto max-w-6xl px-3 md:top-4 md:px-8">
      <div className="isolate relative flex h-16 items-center gap-1 rounded-full pl-5 pr-2.5">
        <LiquidGlass radius={32} blur={10} bend={60} tint="rgb(var(--glass) / 0.7)" />
        <Link href="/" aria-label="Vault home" className="mr-auto rounded-full"><Brand /></Link>
        <nav aria-label="Main" className="mr-2 hidden md:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={isCurrent(link.href) ? "page" : undefined} className={`rounded-full px-4 py-2.5 text-[15px] font-medium transition-colors ${isCurrent(link.href) ? "row-active text-fg" : "text-mute hover:text-fg"}`}>
              {link.label}
            </Link>
          ))}
        </nav>
        <button type="button" onClick={() => update({ mode: mode === "dark" ? "light" : "dark" })} aria-label={mode === "dark" ? "Use light mode" : "Use dark mode"} title={mode === "dark" ? "Light mode" : "Dark mode"} className="icon-btn">
          <Icon name={mode === "dark" ? "sun" : "moon"} />
        </button>
        <Link href={UNLOCK} className="btn btn-primary">{unlocked ? "Open vault" : "Unlock"}</Link>
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-haspopup="dialog" className="icon-btn md:hidden">
          <Icon name="menu" className="h-5 w-5" />
        </button>
      </div>
      {menuOpen ? (
        <Dialog label="Menu" onClose={() => setMenuOpen(false)} className="p-3 pb-8">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={isCurrent(link.href) ? "page" : undefined} onClick={() => setMenuOpen(false)} className={`row !px-4 !py-3.5 text-base font-medium ${isCurrent(link.href) ? "row-active" : ""}`}>
              {link.label}
            </Link>
          ))}
        </Dialog>
      ) : null}
    </header>
  );
}

function Footer() {
  return (
    <footer className="mx-auto mt-24 max-w-6xl px-5 pb-12 md:px-8">
      <div className="grid gap-10 border-t border-white/15 pt-10 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Brand />
          <p className="mt-4 max-w-xs text-[15px] leading-6 text-mute">A secrets manager that runs on your own server and can’t read what you store.</p>
        </div>
        <FooterLinks title="Product" links={[...LINKS.filter((link) => link.href !== "/docs"), { href: UNLOCK, label: "Unlock your vault" }]} />
        <FooterLinks title="Documentation" links={ARTICLES.slice(0, 5).map((article) => ({ href: `/docs/${article.slug}`, label: article.title }))} />
      </div>
    </footer>
  );
}

function FooterLinks({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  return (
    <nav aria-label={title}>
      <h2 className="text-sm font-semibold">{title}</h2>
      <ul className="mt-2 text-[15px] text-mute">
        {links.map((link) => (
          <li key={link.href}><Link href={link.href} className="inline-block rounded py-1.5 hover:text-fg">{link.label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

function NotFound() {
  return (
    <div className="grid min-h-[60dvh] content-center justify-items-start gap-5">
      <h1 className="text-4xl font-semibold tracking-[-0.035em] md:text-5xl">There’s no page here</h1>
      <p className="max-w-md text-lg leading-8 text-mute">The link may be old or mistyped. Your vault isn’t affected.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">Go to the home page</Link>
        <Link href="/docs" className="btn btn-glass">Browse the docs</Link>
      </div>
    </div>
  );
}
