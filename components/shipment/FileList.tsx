"use client";

import { useEffect, useState } from "react";
import { FilePreview } from "@/components/shipment/FilePreview";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconDownload, IconEye, IconTrash } from "@/components/ui/icons";
import { downloadAttachmentFile, readAttachmentBlob } from "@/lib/supabase/files";
import type { Attachment } from "@/lib/types";
import { fileKindLabel, formatBytes, formatDateTime, isImageFile } from "@/lib/utils";

interface FileListProps {
  files: Attachment[];
  onDelete?: (id: string) => void;
}

export function FileList({ files, onDelete }: FileListProps) {
  const toast = useToast();
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Attachment | null>(null);

  if (files.length === 0) {
    return <p className="text-sm text-slate-400">Nessun file allegato.</p>;
  }

  return (
    <>
      <ul className="space-y-2">
      {files.map((file) => (
        <li
          key={file.id}
          className="fact flex items-center gap-3 p-3 transition hover:border-blue-400/50"
        >
          {isImageFile(file) ? (
            <FileThumb file={file} />
          ) : (
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-slate-800 font-mono text-[10px] font-semibold tracking-wide text-slate-200">
              {fileKindLabel(file)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-100">{file.name}</p>
            <p className="text-xs text-slate-400">
              {formatBytes(file.size)} · caricato il {formatDateTime(file.uploadedAt)}
            </p>
          </div>
          <div className="no-print flex shrink-0 gap-1">
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Visualizza ${file.name}`}
              onClick={() => setPreview(file)}
            >
              <IconEye className="h-4 w-4" />
              <span className="hidden sm:inline">Visualizza</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Scarica ${file.name}`}
              onClick={() => {
                void downloadAttachmentFile(file).catch(() => toast.error("Download non riuscito. Riprova."));
              }}
            >
              <IconDownload className="h-4 w-4" />
              <span className="hidden sm:inline">Scarica</span>
            </Button>
            {onDelete ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Elimina ${file.name}`}
                onClick={() => setPendingDelete(file)}
              >
                <IconTrash className="h-4 w-4" />
                <span className="hidden sm:inline">Elimina</span>
              </Button>
            ) : null}
          </div>
        </li>
      ))}
      </ul>
      <FilePreview file={preview} onClose={() => setPreview(null)} />
      <ConfirmDialog
        open={pendingDelete != null}
        title={pendingDelete ? `Eliminare «${pendingDelete.name}»?` : "Eliminare il file?"}
        message="Il file viene tolto dalla scheda."
        confirmLabel="Elimina"
        cancelLabel="Annulla"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) onDelete?.(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </>
  );
}

function FileThumb({ file }: { file: Attachment }) {
  const [src, setSrc] = useState<string | null>(file.dataUrl ?? null);

  useEffect(() => {
    if (file.dataUrl) {
      setSrc(file.dataUrl);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void readAttachmentBlob(file)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  if (!src) {
    return (
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-slate-800 text-[10px] text-slate-300">
        IMG
      </span>
    );
  }

  return <img src={src} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />;
}


