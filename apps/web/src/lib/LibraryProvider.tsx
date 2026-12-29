import type { SecretSummary, WorkspaceSummary } from "@vault/types";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "../auth/authContext";
import { flattenFolders, type FlatFolder } from "./folders";
import { createCollection, createWorkspace, deleteCollection, fetchWorkspaces, fetchWorkspaceTree } from "./hierarchyApi";
import { LibraryContext, type Library } from "./libraryContext";
import { createSecret, deleteSecret, listSecrets } from "./secretsApi";
import { encryptSecretPayload } from "./vaultCrypto";

interface LibraryState {
  workspaces: WorkspaceSummary[];
  workspaceId: string | null;
  secrets: SecretSummary[];
  folders: FlatFolder[];
  loading: boolean;
  error: string | null;
}

const EMPTY: LibraryState = { workspaces: [], workspaceId: null, secrets: [], folders: [], loading: true, error: null };

export function LibraryProvider({ session, children }: { session: Session; children: ReactNode }) {
  const [state, setState] = useState<LibraryState>(EMPTY);
  // The token is refreshed silently every few minutes. Reading it from a ref keeps that from reloading pages.
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const workspaceIdRef = useRef<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async (preferredId: string | null) => {
    const request = ++requestRef.current;
    const { token } = sessionRef.current;
    try {
      const { workspaces } = await fetchWorkspaces(token);
      const workspaceId = workspaces.find((item) => item.id === preferredId)?.id ?? workspaces[0]?.id ?? null;
      const [list, tree] = workspaceId
        ? await Promise.all([listSecrets(token, workspaceId), fetchWorkspaceTree(token, workspaceId)])
        : [null, null];
      if (request !== requestRef.current) {
        return;
      }
      workspaceIdRef.current = workspaceId;
      setState({
        workspaces,
        workspaceId,
        secrets: list?.secrets ?? [],
        folders: flattenFolders(tree?.tree ?? []),
        loading: false,
        error: null,
      });
    } catch (cause) {
      if (request === requestRef.current) {
        const error = cause instanceof Error ? cause.message : "Could not load your vault.";
        setState((current) => ({ ...current, loading: false, error }));
      }
    }
  }, []);

  useEffect(() => {
    void load(null);
  }, [load]);

  const library = useMemo<Library>(() => {
    const token = () => sessionRef.current.token;
    const reload = () => load(workspaceIdRef.current);
    const currentWorkspace = () => {
      if (!workspaceIdRef.current) {
        throw new Error("Create a workspace first.");
      }
      return workspaceIdRef.current;
    };
    return {
      workspaces: state.workspaces,
      workspace: state.workspaces.find((item) => item.id === state.workspaceId) ?? null,
      secrets: state.secrets,
      folders: state.folders,
      loading: state.loading,
      error: state.error,
      reload,
      selectWorkspace: async (id) => {
        if (id === workspaceIdRef.current && !state.error) {
          return;
        }
        // Set before loading, so saving and retrying always use the workspace shown on screen.
        workspaceIdRef.current = id;
        setState((current) => ({ ...current, workspaceId: id, secrets: [], folders: [], loading: true, error: null }));
        await load(id);
      },
      addWorkspace: async (name) => {
        const workspace = await createWorkspace(token(), { name });
        await load(workspace.id);
      },
      addFolder: async (name, parentId) => {
        const folder = await createCollection(token(), currentWorkspace(), { name, parentId });
        await reload();
        return folder.id;
      },
      removeFolder: async (id) => {
        await deleteCollection(token(), currentWorkspace(), id);
        await reload();
      },
      addSecret: async ({ title, tags, secretType, folderId, payload }) => {
        const encryptedPayload = await encryptSecretPayload(sessionRef.current.vaultKey, payload);
        const secret = await createSecret(token(), currentWorkspace(), {
          title,
          tags,
          secretType,
          collectionId: folderId,
          encryptedPayload,
        });
        await reload();
        return secret.id;
      },
      removeSecret: async (id) => {
        await deleteSecret(token(), id);
        await reload();
      },
      listEverywhere: async () => {
        const lists = await Promise.all(state.workspaces.map((workspace) => listSecrets(token(), workspace.id)));
        return lists.flatMap((list) => list.secrets);
      },
    };
  }, [load, state]);

  return <LibraryContext.Provider value={library}>{children}</LibraryContext.Provider>;
}
