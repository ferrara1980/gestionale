"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InfoForm } from "@/components/info/InfoForm";
import { InfoView } from "@/components/info/InfoView";
import { useInfo } from "@/components/providers/InfoProvider";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconArrowLeft } from "@/components/ui/icons";
import { useToast } from "@/components/ui/ToastProvider";
import { blankInfoCard, type InfoCard, type InfoKind } from "@/lib/info";
import { deleteInfoBanner, uploadInfoBanner } from "@/lib/supabase/info-cards";
import type { Attachment } from "@/lib/types";
import { deleteStoredAttachment } from "@/lib/upload-attachment";

export function InfoCreate({ kind }: { kind: InfoKind }) {
  const { save } = useInfo();
  const router = useRouter();
  const toast = useToast();
  const [initial] = useState(() => blankInfoCard(kind));
  const [saving, setSaving] = useState(false);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <PageBar backHref="/info" />
      <div className="hero mb-6 rounded-3xl p-5 sm:p-8">
        <span className="eyebrow">Info Utili</span>
        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Nuova <span className="text-gradient">scheda</span>
        </h1>
      </div>
      <InfoForm
        initial={initial}
        saving={saving}
        onCancel={() => router.push("/info")}
        onSubmit={async (card, bannerFile, removeBanner) => {
          setSaving(true);
          try {
            const stored = await saveCard(card, bannerFile, removeBanner, initial.files, save);
            toast.success("Scheda creata.");
            router.push(`/info/${stored.id}`);
          } catch (error) {
            toast.error("Salvataggio non riuscito. Riprova.");
            setSaving(false);
            throw error;
          }
        }}
      />
    </div>
  );
}

export function InfoDetail({ id }: { id: string }) {
  const { cards, ready, remove, save } = useInfo();
  const router = useRouter();
  const toast = useToast();
  const card = cards.find((item) => item.id === id);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!ready) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div className="h-14 animate-pulse rounded-2xl bg-slate-800/70" />
        <div className="h-80 animate-pulse rounded-3xl bg-slate-800/70" />
      </div>
    );
  }

  if (!card) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-white">Scheda non trovata</h1>
        <Link href="/info" className={`${buttonClass("primary")} mt-6`}>
          Torna a Info Utili
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <div
        className="toolbar no-print sticky z-30 mb-6 px-3 py-2.5 sm:px-4"
        style={{ top: "calc(var(--app-header-height, 4.5rem) + 0.75rem)" }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/info" className="back-link">
            <IconArrowLeft className="h-4 w-4" />
            Torna a Info Utili
          </Link>
          {editing ? null : (
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                Modifica
              </Button>
              <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
                Elimina
              </Button>
            </div>
          )}
        </div>
      </div>

      {editing ? (
        <InfoForm
          initial={card}
          saving={saving}
          onCancel={() => setEditing(false)}
          onSubmit={async (next, bannerFile, removeBanner) => {
            setSaving(true);
            try {
              await saveCard(next, bannerFile, removeBanner, card.files, save);
              setEditing(false);
              toast.success("Modifiche salvate.");
            } catch (error) {
              toast.error("Salvataggio non riuscito. Riprova.");
              throw error;
            } finally {
              setSaving(false);
            }
          }}
        />
      ) : (
        <InfoView card={card} />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Eliminare «${card.name}»?`}
        message="La scheda sarà rimossa dal registro condiviso. L'operazione non si può annullare."
        confirmLabel="Elimina scheda"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          void (async () => {
            try {
              await remove(card.id);
              try {
                if (card.bannerPath) await deleteInfoBanner(card.bannerPath);
              } catch {
                // La scheda è già tolta dal registro.
              }
              for (const file of card.files) {
                try {
                  await deleteStoredAttachment(file.id);
                } catch {
                  // Il file può restare nel bucket. La scheda non c'è più.
                }
              }
              toast.success("Scheda eliminata.");
              router.push("/info");
            } catch {
              toast.error("Eliminazione non riuscita. Riprova.");
              setConfirmDelete(false);
            }
          })();
        }}
      />
    </div>
  );
}

async function saveCard(
  card: InfoCard,
  bannerFile: File | null,
  removeBanner: boolean,
  previousFiles: Attachment[],
  save: (card: InfoCard) => Promise<InfoCard>,
): Promise<InfoCard> {
  if (card.files.some((file) => file.dataUrl)) {
    throw new Error("Allegato non caricato.");
  }
  let bannerPath = removeBanner ? "" : card.bannerPath;
  const previousBanner = card.bannerPath;
  if (bannerFile) {
    const id = crypto.randomUUID();
    await uploadInfoBanner(id, bannerFile, bannerFile.type || "image/jpeg");
    bannerPath = id;
  }
  const stored = await save({
    ...card,
    bannerPath,
    files: card.files.map(({ dataUrl: _dataUrl, ...file }) => file),
    updatedAt: new Date().toISOString(),
  });
  if (previousBanner && previousBanner !== bannerPath) {
    try {
      await deleteInfoBanner(previousBanner);
    } catch {
      // La scheda è già aggiornata. Il file precedente può restare nel bucket.
    }
  }
  const kept = new Set(card.files.map((file) => file.id));
  for (const file of previousFiles) {
    if (kept.has(file.id)) continue;
    try {
      await deleteStoredAttachment(file.id);
    } catch {
      // La scheda è già aggiornata. Il file tolto può restare nel bucket.
    }
  }
  return stored;
}

function PageBar({ backHref }: { backHref: string }) {
  return (
    <div className="mb-4">
      <Link href={backHref} className="back-link">
        <IconArrowLeft className="h-4 w-4" />
        Torna a Info Utili
      </Link>
    </div>
  );
}
