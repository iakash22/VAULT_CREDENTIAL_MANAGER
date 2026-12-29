import type { SecretType } from "@vault/types";
import type { IconName } from "../components/ui/Icon";

export type Page = "home" | "secrets" | "folders" | "ssh" | "security" | "settings";

export interface Route {
  page: Page;
  /** Selected folder on Folders, or the folder filter on Secrets. */
  folderId?: string;
  type?: SecretType;
  secretId?: string;
}

export const NAV: Array<{ page: Page; label: string; icon: IconName }> = [
  { page: "home", label: "Overview", icon: "home" },
  { page: "secrets", label: "Secrets", icon: "lock" },
  { page: "folders", label: "Folders", icon: "folder" },
  { page: "ssh", label: "SSH keys", icon: "terminal" },
  { page: "security", label: "Security", icon: "shield" },
  { page: "settings", label: "Settings", icon: "settings" },
];
