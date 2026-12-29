import type { CollectionTreeNode } from "@vault/types";

export interface FlatFolder {
  id: string;
  name: string;
  depth: number;
  /** Names from the top level down to this folder. */
  path: string[];
  node: CollectionTreeNode;
  /** Secrets in this folder and everything under it. */
  total: number;
  /** This folder's id plus every id under it. */
  ids: string[];
}

export function flattenFolders(nodes: CollectionTreeNode[], parents: string[] = []): FlatFolder[] {
  return nodes.flatMap((node) => {
    const path = [...parents, node.name];
    const below = flattenFolders(node.children, path);
    const direct = below.filter((folder) => folder.depth === parents.length + 1);
    return [
      {
        id: node.id,
        name: node.name,
        depth: parents.length,
        path,
        node,
        total: node.secrets.length + direct.reduce((sum, folder) => sum + folder.total, 0),
        ids: [node.id, ...below.map((folder) => folder.id)],
      },
      ...below,
    ];
  });
}
