"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  loginSchema,
  changePasswordSchema,
  createUserSchema,
  treeInputSchema,
  nodeInputSchema,
  showcaseCardInputSchema,
  siteSettingsInputSchema,
  mediaAltSchema,
} from "@/lib/validation/schemas";
import { parseSpecificationsText } from "@/lib/domain/text";
import { signIn, signOut, changeOwnPassword, createUser, setUserRole, removeUser, renameUser } from "@/lib/services/auth-service";
import { createTree, updateTree, deleteTree, reorderTrees } from "@/lib/services/tree-service";
import {
  createNode,
  updateNode,
  deleteNode,
  moveNode,
  reorderNodes,
  setNodePublished,
  setNodeKind,
} from "@/lib/services/node-service";
import {
  createShowcaseCard,
  updateShowcaseCard,
  deleteShowcaseCard,
  reorderShowcaseCards,
  setShowcaseCardPublished,
} from "@/lib/services/card-service";
import { saveSettings } from "@/lib/services/settings-service";
import { uploadMedia, updateMediaAlt, deleteMedia, MediaInUseError, MAX_UPLOAD_BYTES } from "@/lib/services/media-service";
import { getDb } from "@/lib/db";
import { getNodeById } from "@/lib/repositories/nodes";
import { SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/auth/session";
import { getClientKey, isSafeRelativePath } from "@/lib/request";
import { requireActionAdmin, requireActionUser, toFailure, parseOrThrow, isNextControlFlow, type ActionResult } from "@/lib/actions";

const uuid = z.string().uuid();

/* -------------------------------------------------------------------------- */
/*  FormData helpers                                                           */
/* -------------------------------------------------------------------------- */

function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function bool(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

function optionalStr(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

/* -------------------------------------------------------------------------- */
/*  Authentication                                                             */
/* -------------------------------------------------------------------------- */

export type LoginState = ActionResult<{ redirectTo: string }> | null;

export async function loginAction(_prev: LoginState, formData: FormData): Promise<ActionResult<{ redirectTo: string }>> {
  const next = formData.get("next");
  const nextPath = typeof next === "string" ? next : null;
  const redirectTo = isSafeRelativePath(nextPath) && /^\/admin(\/|$|\?)/.test(nextPath) ? nextPath : "/admin";
  try {
    const input = parseOrThrow(loginSchema, { email: formData.get("email"), password: formData.get("password") });
    const clientKey = await getClientKey();
    const { token, expiresAt } = await signIn(input, clientKey);
    const jar = await cookies();
    jar.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });
    return { ok: true, data: { redirectTo } };
  } catch (err) {
    return toFailure(err);
  }
}

export async function logoutAction(): Promise<void> {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    await signOut(token);
    jar.delete(SESSION_COOKIE);
  } catch {
    // Even if the session was already gone, send the user back to the login page.
  }
  redirect("/admin/login");
}

/* -------------------------------------------------------------------------- */
/*  Account                                                                    */
/* -------------------------------------------------------------------------- */

export async function changePasswordAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireActionUser();
    const input = parseOrThrow(changePasswordSchema, {
      currentPassword: formData.get("currentPassword"),
      newPassword: formData.get("newPassword"),
    });
    await changeOwnPassword(user.id, input.currentPassword, input.newPassword);
    // changeOwnPassword deletes every session for the user, including this one: sign in again.
    const jar = await cookies();
    jar.delete(SESSION_COOKIE);
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

/* -------------------------------------------------------------------------- */
/*  Users (admin only)                                                         */
/* -------------------------------------------------------------------------- */

export async function createUserAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    await requireActionAdmin();
    const input = parseOrThrow(createUserSchema, {
      email: formData.get("email"),
      name: formData.get("name"),
      password: formData.get("password"),
      role: formData.get("role"),
    });
    await createUser(input);
    revalidatePath("/admin/users");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function setUserRoleAction(userId: string, role: "admin" | "editor"): Promise<ActionResult> {
  try {
    const actor = await requireActionAdmin();
    await setUserRole(parseOrThrow(uuid, userId), parseOrThrow(z.enum(["admin", "editor"]), role), actor.id);
    revalidatePath("/admin/users");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function removeUserAction(userId: string): Promise<ActionResult> {
  try {
    const actor = await requireActionAdmin();
    await removeUser(parseOrThrow(uuid, userId), actor.id);
    revalidatePath("/admin/users");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function renameUserAction(userId: string, name: string): Promise<ActionResult> {
  try {
    await requireActionAdmin();
    await renameUser(parseOrThrow(uuid, userId), parseOrThrow(z.string().trim().min(1).max(120), name));
    revalidatePath("/admin/users");
    return { ok: true, data: undefined };
  } catch (err) {
    if (isNextControlFlow(err)) throw err;
    return toFailure(err);
  }
}

/* -------------------------------------------------------------------------- */
/*  Collections (trees)                                                        */
/* -------------------------------------------------------------------------- */

export type CreateState = ActionResult<string> | null;

export async function createTreeAction(_prev: CreateState, formData: FormData): Promise<ActionResult<string>> {
  try {
    await requireActionUser();
    const input = parseOrThrow(treeInputSchema, {
      name: str(formData, "name"),
      slug: str(formData, "slug"),
      description: str(formData, "description"),
      isPublished: bool(formData, "isPublished"),
    });
    const created = await createTree(input);
    revalidatePath("/admin/collections");
    return { ok: true, data: created.id };
  } catch (err) {
    return toFailure(err);
  }
}

export async function updateTreeAction(treeId: string, _prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    await requireActionUser();
    const input = parseOrThrow(treeInputSchema, {
      name: str(formData, "name"),
      slug: str(formData, "slug"),
      description: str(formData, "description"),
      isPublished: bool(formData, "isPublished"),
    });
    await updateTree(parseOrThrow(uuid, treeId), input);
    revalidatePath("/admin/collections");
    revalidatePath(`/admin/collections/${treeId}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function deleteTreeAction(treeId: string): Promise<ActionResult> {
  try {
    await requireActionUser();
    await deleteTree(parseOrThrow(uuid, treeId));
    revalidatePath("/admin/collections");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function reorderTreesAction(orderedIds: string[]): Promise<ActionResult> {
  try {
    await requireActionUser();
    await reorderTrees(parseOrThrow(z.array(uuid).min(1).max(200), orderedIds));
    revalidatePath("/admin/collections");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

/* -------------------------------------------------------------------------- */
/*  Nodes                                                                      */
/* -------------------------------------------------------------------------- */

function nodeInputFromForm(formData: FormData) {
  const galleryRaw = formData.getAll("galleryMediaIds").filter((v): v is string => typeof v === "string" && v.length > 0);
  return {
    treeId: str(formData, "treeId"),
    parentId: str(formData, "parentId"),
    kind: str(formData, "kind"),
    name: str(formData, "name"),
    slug: str(formData, "slug"),
    description: str(formData, "description"),
    isPublished: bool(formData, "isPublished"),
    isFeatured: bool(formData, "isFeatured"),
    coverMediaId: str(formData, "coverMediaId"),
    sku: str(formData, "sku"),
    priceDisplay: str(formData, "priceDisplay"),
    specifications: parseSpecificationsText(str(formData, "specifications")),
    galleryMediaIds: galleryRaw,
  };
}

export async function createNodeAction(_prev: CreateState, formData: FormData): Promise<ActionResult<string>> {
  try {
    await requireActionUser();
    const input = parseOrThrow(nodeInputSchema, nodeInputFromForm(formData));
    const created = await createNode(input);
    revalidatePath("/admin/collections");
    return { ok: true, data: created.id };
  } catch (err) {
    return toFailure(err);
  }
}

export async function updateNodeAction(nodeId: string, _prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    await requireActionUser();
    const input = parseOrThrow(nodeInputSchema, nodeInputFromForm(formData));
    await updateNode(parseOrThrow(uuid, nodeId), input);
    revalidatePath("/admin/collections");
    revalidatePath(`/admin/collections/${input.treeId}`);
    revalidatePath(`/admin/collections/node/${nodeId}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function deleteNodeAction(nodeId: string): Promise<ActionResult<{ treeId: string }>> {
  try {
    await requireActionUser();
    const id = parseOrThrow(uuid, nodeId);
    const node = await getNodeById(getDb(), id);
    if (!node) return { ok: false, error: "Page not found" };
    await deleteNode(id);
    revalidatePath("/admin/collections");
    revalidatePath(`/admin/collections/${node.treeId}`);
    return { ok: true, data: { treeId: node.treeId } };
  } catch (err) {
    return toFailure(err);
  }
}

export async function moveNodeAction(nodeId: string, newParentId: string | null, position?: number): Promise<ActionResult> {
  try {
    await requireActionUser();
    await moveNode(parseOrThrow(uuid, nodeId), parseOrThrow(uuid.nullable(), newParentId ?? null), position);
    revalidatePath("/admin/collections");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function reorderNodesAction(treeId: string, parentId: string | null, orderedIds: string[]): Promise<ActionResult> {
  try {
    await requireActionUser();
    await reorderNodes(parseOrThrow(uuid, treeId), parseOrThrow(uuid.nullable(), parentId), parseOrThrow(z.array(uuid).min(1).max(500), orderedIds));
    revalidatePath(`/admin/collections/${treeId}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function setNodePublishedAction(nodeId: string, isPublished: boolean): Promise<ActionResult> {
  try {
    await requireActionUser();
    await setNodePublished(parseOrThrow(uuid, nodeId), parseOrThrow(z.boolean(), isPublished));
    revalidatePath("/admin/collections");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function setNodeKindAction(nodeId: string, kind: "cluster" | "product"): Promise<ActionResult> {
  try {
    await requireActionUser();
    await setNodeKind(parseOrThrow(uuid, nodeId), parseOrThrow(z.enum(["cluster", "product"]), kind));
    revalidatePath("/admin/collections");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

/* -------------------------------------------------------------------------- */
/*  Showcase cards                                                             */
/* -------------------------------------------------------------------------- */

function cardInputFromForm(formData: FormData) {
  return {
    title: str(formData, "title"),
    subtitle: str(formData, "subtitle"),
    description: str(formData, "description"),
    mediaId: str(formData, "mediaId"),
    linkType: str(formData, "linkType") || "none",
    linkUrl: str(formData, "linkUrl"),
    linkTreeId: str(formData, "linkTreeId"),
    linkNodeId: str(formData, "linkNodeId"),
    isPublished: bool(formData, "isPublished"),
  };
}

export async function createCardAction(_prev: CreateState, formData: FormData): Promise<ActionResult<string>> {
  try {
    await requireActionUser();
    const input = parseOrThrow(showcaseCardInputSchema, cardInputFromForm(formData));
    const created = await createShowcaseCard(input);
    revalidatePath("/admin/cards");
    return { ok: true, data: created.id };
  } catch (err) {
    return toFailure(err);
  }
}

export async function updateCardAction(cardId: string, _prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    await requireActionUser();
    const input = parseOrThrow(showcaseCardInputSchema, cardInputFromForm(formData));
    await updateShowcaseCard(parseOrThrow(uuid, cardId), input);
    revalidatePath("/admin/cards");
    revalidatePath(`/admin/cards/${cardId}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function deleteCardAction(cardId: string): Promise<ActionResult> {
  try {
    await requireActionUser();
    await deleteShowcaseCard(parseOrThrow(uuid, cardId));
    revalidatePath("/admin/cards");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function reorderCardsAction(orderedIds: string[]): Promise<ActionResult> {
  try {
    await requireActionUser();
    await reorderShowcaseCards(parseOrThrow(z.array(uuid).min(1).max(500), orderedIds));
    revalidatePath("/admin/cards");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function setCardPublishedAction(cardId: string, isPublished: boolean): Promise<ActionResult> {
  try {
    await requireActionUser();
    await setShowcaseCardPublished(parseOrThrow(uuid, cardId), parseOrThrow(z.boolean(), isPublished));
    revalidatePath("/admin/cards");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

/* -------------------------------------------------------------------------- */
/*  Site settings                                                              */
/* -------------------------------------------------------------------------- */

export async function saveSettingsAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    await requireActionUser();
    const storyPoints = str(formData, "storyPoints")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const input = parseOrThrow(siteSettingsInputSchema, {
      brandName: str(formData, "brandName"),
      tagline: str(formData, "tagline"),
      announcement: str(formData, "announcement"),
      heroEyebrow: str(formData, "heroEyebrow"),
      heroTitle: str(formData, "heroTitle"),
      heroSubtitle: str(formData, "heroSubtitle"),
      heroMediaId: str(formData, "heroMediaId"),
      heroPrimaryLabel: str(formData, "heroPrimaryLabel"),
      heroPrimaryHref: str(formData, "heroPrimaryHref"),
      heroSecondaryLabel: str(formData, "heroSecondaryLabel"),
      heroSecondaryHref: str(formData, "heroSecondaryHref"),
      storyEyebrow: str(formData, "storyEyebrow"),
      storyTitle: str(formData, "storyTitle"),
      storyBody: str(formData, "storyBody"),
      storyMediaId: str(formData, "storyMediaId"),
      storyPoints,
      contactEmail: str(formData, "contactEmail"),
      contactPhone: str(formData, "contactPhone"),
      address: str(formData, "address"),
      instagramUrl: str(formData, "instagramUrl"),
      facebookUrl: str(formData, "facebookUrl"),
      footerNote: str(formData, "footerNote"),
      seoTitle: str(formData, "seoTitle"),
      seoDescription: str(formData, "seoDescription"),
    });
    await saveSettings(input);
    revalidatePath("/admin/settings");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

/* -------------------------------------------------------------------------- */
/*  Media                                                                      */
/* -------------------------------------------------------------------------- */

export type UploadState = ActionResult<{ id: string; filename: string }> | null;

export async function uploadMediaAction(_prev: UploadState, formData: FormData): Promise<ActionResult<{ id: string; filename: string }>> {
  try {
    await requireActionUser();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: "Choose an image file to upload" };
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return { ok: false, error: `Images must be ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB or smaller` };
    }
    const altText = optionalStr(formData, "altText") ?? "";
    const bytes = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadMedia({ bytes, filename: file.name, mimeType: file.type, altText });
    revalidatePath("/admin/media");
    return { ok: true, data: { id: uploaded.id, filename: uploaded.filename } };
  } catch (err) {
    return toFailure(err);
  }
}

export async function updateMediaAltAction(mediaId: string, _prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  void _prev;
  try {
    await requireActionUser();
    const input = parseOrThrow(mediaAltSchema, { altText: str(formData, "altText") });
    await updateMediaAlt(parseOrThrow(uuid, mediaId), input.altText);
    revalidatePath("/admin/media");
    return { ok: true, data: undefined };
  } catch (err) {
    return toFailure(err);
  }
}

export async function deleteMediaAction(mediaId: string): Promise<ActionResult> {
  try {
    await requireActionUser();
    await deleteMedia(parseOrThrow(uuid, mediaId));
    revalidatePath("/admin/media");
    return { ok: true, data: undefined };
  } catch (err) {
    if (err instanceof MediaInUseError) {
      return { ok: false, error: err.message };
    }
    return toFailure(err);
  }
}
