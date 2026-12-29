import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "./auth/authContext";
import { useAuth } from "./auth/useAuth";
import { ChangePasswordDialog } from "./components/ChangePasswordDialog";
import { RotateDialog } from "./components/RotateDialog";
import { AddSecretDialog, EditSecretDialog } from "./components/SecretDialog";
import { AppShell } from "./components/AppShell";
import { CommandPalette } from "./components/CommandPalette";
import { NameDialog } from "./components/NameDialog";
import { ConfirmProvider } from "./components/ui/ConfirmDialog";
import { LiquidBackdrop } from "./components/ui/LiquidBackdrop";
import { LibraryProvider } from "./lib/LibraryProvider";
import { useLibrary } from "./lib/libraryContext";
import { finishSplash } from "./lib/splash";
import { AppContext, type AppActions } from "./navigation/appContext";
import { useAppearance } from "./theme/appearanceContext";
import { CREATE, goTo, UNLOCK, usePath } from "./navigation/path";
import { createRouteTrail, type RouteTrail } from "./navigation/routeTrail";
import { useRoute } from "./navigation/useRoute";
import { AuthPage } from "./pages/Auth";
import { FoldersPage } from "./pages/Folders";
import { HomePage } from "./pages/Home";
import { PublicSite } from "./pages/public/PublicSite";
import { SecretsPage } from "./pages/Secrets";
import { SecurityPage } from "./pages/Security";
import { SettingsPage } from "./pages/Settings";
import { SshKeysPage } from "./pages/SshKeys";
import { Welcome } from "./pages/Welcome";

export function App() {
  const path = usePath();
  const { session, lock } = useAuth();
  const { liquid } = useAppearance();
  const [pulse, setPulse] = useState("start");
  const [trail] = useState(createRouteTrail);

  const inVault = path === UNLOCK || path === CREATE;

  useEffect(finishSplash, []);

  // Locking forgets which secrets were open.
  useEffect(() => {
    if (!session) {
      trail.clear();
    }
  }, [session, trail]);

  useEffect(() => {
    if (session && path === CREATE) {
      goTo(UNLOCK, { replace: true });
    }
  }, [path, session]);

  return (
    <>
      <LiquidBackdrop vivid={path === "/" || (inVault && !session)} pulse={inVault ? pulse : path} colors={liquid} />
      {!inVault ? (
        <PublicSite path={path} />
      ) : session ? (
        // Inside the unlocked vault, so locking also removes any open confirmation.
        <ConfirmProvider>
          <LibraryProvider session={session}>
            <Vault session={session} lock={lock} trail={trail} onMove={setPulse} />
          </LibraryProvider>
        </ConfirmProvider>
      ) : (
        <AuthPage mode={path === CREATE ? "register" : "login"} />
      )}
    </>
  );
}

type Overlay = { kind: "search" } | { kind: "add"; folderId?: string } | { kind: "edit" | "rotate"; secretId: string } | { kind: "workspace" | "password" };

interface VaultProps {
  session: Session;
  lock: () => void;
  trail: RouteTrail;
  onMove: (page: string) => void;
}

function Vault({ session, lock, trail, onMove }: VaultProps) {
  const { route, navigate } = useRoute(trail);
  const { workspaces, loading, error, addWorkspace } = useLibrary();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const close = useCallback(() => setOverlay(null), []);
  const hasWorkspace = workspaces.length > 0;

  useEffect(() => onMove(route.page), [onMove, route.page]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Opening something over a dialog would throw away what was typed in it.
      const dialogOpen = document.querySelector('[aria-modal="true"]') !== null;
      if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setOverlay((current) => (current?.kind === "search" ? null : dialogOpen ? current : { kind: "search" }));
        return;
      }
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea");
      if (dialogOpen || typing || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (event.key === "/") {
        event.preventDefault();
        setOverlay({ kind: "search" });
      } else if (event.key.toLowerCase() === "n" && hasWorkspace) {
        event.preventDefault();
        setOverlay({ kind: "add" });
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hasWorkspace]);

  const actions = useMemo<AppActions>(
    () => ({
      route,
      navigate,
      lock,
      openSearch: () => setOverlay({ kind: "search" }),
      // A secret needs a workspace to live in, so ask for that first.
      openAddSecret: (folderId) => setOverlay(hasWorkspace ? { kind: "add", folderId } : { kind: "workspace" }),
      openEditSecret: (secretId) => setOverlay({ kind: "edit", secretId }),
      openRotateSecret: (secretId) => setOverlay({ kind: "rotate", secretId }),
      openNewWorkspace: () => setOverlay({ kind: "workspace" }),
      openChangePassword: () => setOverlay({ kind: "password" }),
    }),
    [hasWorkspace, lock, navigate, route],
  );

  const needsWorkspace = !loading && !error && !hasWorkspace && route.page !== "settings";

  return (
    <AppContext.Provider value={actions}>
      <AppShell username={session.user.username}>
        {needsWorkspace ? (
          <Welcome username={session.user.username} />
        ) : (
          <>
            {route.page === "home" ? <HomePage username={session.user.username} /> : null}
            {route.page === "secrets" ? <SecretsPage /> : null}
            {route.page === "folders" ? <FoldersPage /> : null}
            {route.page === "ssh" ? <SshKeysPage /> : null}
            {route.page === "security" ? <SecurityPage /> : null}
            {route.page === "settings" ? <SettingsPage session={session} /> : null}
          </>
        )}
      </AppShell>
      {overlay?.kind === "search" ? <CommandPalette onClose={close} /> : null}
      {overlay?.kind === "add" ? <AddSecretDialog initialFolderId={overlay.folderId} onClose={close} /> : null}
      {overlay?.kind === "edit" ? <EditSecretDialog secretId={overlay.secretId} onClose={close} /> : null}
      {overlay?.kind === "rotate" ? <RotateDialog secretId={overlay.secretId} onClose={close} /> : null}
      {overlay?.kind === "password" ? <ChangePasswordDialog session={session} onClose={close} /> : null}
      {overlay?.kind === "workspace" ? (
        <NameDialog title="New workspace" label="Workspace name" placeholder="Office" submitLabel="Create workspace" onSubmit={addWorkspace} onClose={close} />
      ) : null}
    </AppContext.Provider>
  );
}
