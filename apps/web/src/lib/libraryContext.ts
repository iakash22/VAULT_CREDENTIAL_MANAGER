import type { SecretDetail, SecretPayload, SecretSummary, SecretType, WorkspaceSummary } from "@vault/types";
import { createContext, useContext } from "react";
import type { FlatFolder } from "./folders";

export interface NewSecret {
  title: string;
  tags: string[];
  secretType: SecretType;
  folderId: string | null;
  payload: SecretPayload;
}

export interface SecretChange {
  title: string;
  tags: string[];
  folderId: string | null;
  /** Leave out if the contents are the same, so no version is kept. */
  payload?: SecretPayload;
  /** The password, key or token itself is new. */
  rotated?: boolean;
}

export interface Library {
  workspaces: WorkspaceSummary[];
  /** The workspace every page is looking at. */
  workspace: WorkspaceSummary | null;
  secrets: SecretSummary[];
  folders: FlatFolder[];
  /** True until the current workspace has loaded once. */
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  selectWorkspace: (id: string) => Promise<void>;
  addWorkspace: (name: string) => Promise<void>;
  addFolder: (name: string, parentId: string | null) => Promise<string>;
  removeFolder: (id: string) => Promise<void>;
  addSecret: (secret: NewSecret) => Promise<string>;
  /** These take the copy being changed, and fail if the server has a newer one. */
  updateSecret: (from: SecretDetail, change: SecretChange) => Promise<void>;
  startRotation: (from: SecretDetail, pending: SecretPayload) => Promise<void>;
  finishRotation: (from: SecretDetail, payload: SecretPayload) => Promise<void>;
  cancelRotation: (from: SecretDetail) => Promise<void>;
  restoreVersion: (from: SecretDetail, versionId: string) => Promise<void>;
  removeSecret: (id: string) => Promise<void>;
  /** Secrets from every workspace, for global search. */
  listEverywhere: () => Promise<SecretSummary[]>;
}

export const LibraryContext = createContext<Library | null>(null);

export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) {
    throw new Error("useLibrary must be used within LibraryProvider");
  }
  return library;
}
