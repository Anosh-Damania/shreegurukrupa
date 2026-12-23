/**
 * Lightweight image descriptor shared between the server (admin data loaders) and the
 * client (media pickers). Contains everything the picker and preview need, nothing more.
 */
export interface MediaOption {
  id: string;
  filename: string;
  width: number;
  height: number;
  altText: string;
}

export function toMediaOption(m: { id: string; filename: string; width: number; height: number; altText: string }): MediaOption {
  return { id: m.id, filename: m.filename, width: m.width, height: m.height, altText: m.altText };
}

/** A tree/node pair used to render the "link to page" picker, grouped by collection. */
export interface NodeLinkOption {
  id: string;
  label: string;
  depth: number;
  kind: "cluster" | "product";
  treeId: string;
  treeName: string;
}

export interface TreeLinkOption {
  id: string;
  name: string;
  slug: string;
  isPublished: boolean;
}
