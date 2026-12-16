import { isInfoKind, type InfoCard, type InfoKind, type InfoSite } from "@/lib/info";
import { NetworkError, isNetworkError } from "@/lib/network-error";
import { ATTACHMENT_BUCKET } from "@/lib/supabase/files";
import { getSupabase, requireUserId } from "@/lib/supabase/browser";
import type { Attachment } from "@/lib/types";

export interface InfoCardRow {
  id: string;
  user_id: string | null;
  kind: string;
  name: string;
  sites: unknown;
  body: string;
  banner_path: string;
  files: unknown;
  drive_url: string;
  created_at: string;
  updated_at: string;
}

export const INFO_COLUMNS =
  "id, user_id, kind, name, sites, body, banner_path, files, drive_url, created_at, updated_at";

function raise(error: { message: string } | null): void {
  if (!error) return;
  if (isNetworkError(error)) throw new NetworkError();
  throw new Error(error.message);
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function emailsOf(record: Record<string, unknown>): string[] {
  const fromList = Array.isArray(record.emails)
    ? record.emails.flatMap((item) => (typeof item === "string" ? [item] : []))
    : [];
  if (fromList.some((item) => item.trim())) return fromList;
  const legacy = textOf(record.email);
  return legacy ? [legacy] : fromList;
}

function filesOf(value: unknown): Attachment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const id = textOf(record.id);
    if (!id) return [];
    const size = typeof record.size === "number" && Number.isFinite(record.size) ? record.size : 0;
    return [
      {
        id,
        name: textOf(record.name) || "allegato",
        size,
        mimeType: textOf(record.mimeType) || "application/octet-stream",
        uploadedAt: textOf(record.uploadedAt),
      },
    ];
  });
}

function sitesOf(value: unknown): InfoSite[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const id = typeof record.id === "string" && record.id ? record.id : `sede-${index + 1}`;
    return [
      {
        id,
        sede: textOf(record.sede),
        note: textOf(record.note),
        address: textOf(record.address),
        contact: textOf(record.contact),
        phone: textOf(record.phone),
        cell: textOf(record.cell),
        emails: emailsOf(record),
      },
    ];
  });
}

export function rowToInfoCard(row: InfoCardRow): InfoCard {
  if (!isInfoKind(row.kind)) throw new Error("Tipo di scheda non riconosciuto.");
  return {
    id: row.id,
    kind: row.kind,
    name: row.name ?? "",
    sites: sitesOf(row.sites),
    body: row.body ?? "",
    bannerPath: row.banner_path ?? "",
    files: filesOf(row.files),
    driveUrl: row.drive_url ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cardToRow(card: InfoCard, userId: string): InfoCardRow {
  return {
    id: card.id,
    user_id: userId,
    kind: card.kind,
    name: card.name,
    sites: card.sites,
    body: card.body,
    banner_path: card.bannerPath,
    files: card.files.map(({ dataUrl: _dataUrl, ...file }) => file),
    drive_url: card.driveUrl,
    created_at: card.createdAt,
    updated_at: card.updatedAt,
  };
}

export async function getInfoCards(): Promise<InfoCard[]> {
  await requireUserId();
  const { data, error } = await getSupabase()
    .from("info_cards")
    .select(INFO_COLUMNS)
    .order("name", { ascending: true });
  raise(error);
  return ((data ?? []) as InfoCardRow[]).map(rowToInfoCard);
}

export async function upsertInfoCard(card: InfoCard): Promise<InfoCard> {
  const userId = await requireUserId();
  const { data, error } = await getSupabase()
    .from("info_cards")
    .upsert(cardToRow(card, userId))
    .select(INFO_COLUMNS)
    .single();
  raise(error);
  return rowToInfoCard(data as InfoCardRow);
}

export async function deleteInfoCard(id: string): Promise<void> {
  await requireUserId();
  const { error } = await getSupabase().from("info_cards").delete().eq("id", id);
  raise(error);
}

export async function uploadInfoBanner(id: string, file: Blob, mime: string): Promise<void> {
  await requireUserId();
  const { error } = await getSupabase().storage.from(ATTACHMENT_BUCKET).upload(id, file, {
    upsert: true,
    contentType: mime || "image/jpeg",
  });
  raise(error);
}

export async function deleteInfoBanner(path: string): Promise<void> {
  if (!path) return;
  await requireUserId();
  const { error } = await getSupabase().storage.from(ATTACHMENT_BUCKET).remove([path]);
  if (error && !isNetworkError(error)) return;
  if (error && isNetworkError(error)) throw new NetworkError();
}

export function kindFromQuery(value: string | null): InfoKind | null {
  return value && isInfoKind(value) ? value : null;
}
