"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Attachment } from "@/lib/types";
import { downloadAttachmentFile, readAttachmentBlob } from "@/lib/supabase/files";
import { useToast } from "@/components/ui/ToastProvider";
import {
  attachmentObjectUrl,
  attachmentText,
  isImageFile,
  isPdfFile,
  isTextFile,
} from "@/lib/utils";

export function FilePreview({ file, onClose }: { file: Attachment | null; onClose: () => void }) {
  const toast = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setLoadedId(null);
      setUrl(null);
      setText(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    const current = file;

    async function load() {
      try {
        if (current.dataUrl && (isPdfFile(current) || isImageFile(current))) {
          objectUrl = attachmentObjectUrl(current);
          if (cancelled) return;
          setUrl(objectUrl);
          setText(null);
          setTruncated(false);
        } else if (current.dataUrl && isTextFile(current)) {
          const decoded = attachmentText(current);
          if (cancelled) return;
          setUrl(null);
          setText(decoded.text);
          setTruncated(decoded.truncated);
        } else if (!current.dataUrl && (isPdfFile(current) || isImageFile(current))) {
          const blob = await readAttachmentBlob(current);
          objectUrl = URL.createObjectURL(blob);
          if (cancelled) return;
          setUrl(objectUrl);
          setText(null);
          setTruncated(false);
        } else if (!current.dataUrl && isTextFile(current)) {
          const blob = await readAttachmentBlob(current);
          const decoded = new TextDecoder("utf-8", { fatal: false }).decode(
            new Uint8Array(await blob.arrayBuffer()),
          );
          if (cancelled) return;
          const cut = decoded.length > 200_000;
          setUrl(null);
          setText(cut ? decoded.slice(0, 200_000) : decoded);
          setTruncated(cut);
        } else {
          if (cancelled) return;
          setUrl(null);
          setText(null);
          setTruncated(false);
        }
        if (!cancelled) {
          setFailed(false);
          setLoadedId(current.id);
        }
      } catch {
        if (cancelled) return;
        setUrl(null);
        setText(null);
        setFailed(true);
        setLoadedId(current.id);
      }
    }

    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  useEffect(() => {
    if (!file) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [file, onClose]);

  if (!file) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button type="button" aria-label="Chiudi anteprima" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="anteprima-titolo"
        className="relative flex max-h-[100dvh] w-full flex-col rounded-t-2xl border border-slate-600 bg-slate-900 shadow-2xl shadow-black/50 sm:max-h-[92vh] sm:max-w-5xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-700 px-4 py-3">
          <div className="min-w-0">
            <h2 id="anteprima-titolo" className="truncate font-display text-lg font-semibold text-white">
              {file.name}
            </h2>
            <p className="text-xs text-slate-400">Anteprima</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void downloadAttachmentFile(file).catch(() => toast.error("Download non riuscito. Riprova."));
              }}
            >
              Scarica
            </Button>
            <Button size="sm" variant="secondary" onClick={onClose}>
              Chiudi
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-4">
          {loadedId !== file.id ? (
            <p className="text-sm text-slate-300">Apertura dell&apos;anteprima…</p>
          ) : failed ? (
            <p className="text-sm text-slate-300">Impossibile mostrare questo file.</p>
          ) : url && isImageFile(file) ? (
            <div className="flex min-h-[50vh] items-center justify-center">
              <img src={url} alt={file.name} className="max-h-[75vh] max-w-full object-contain" />
            </div>
          ) : url && isPdfFile(file) ? (
            <iframe title={`Anteprima di ${file.name}`} src={url} className="h-[75vh] w-full rounded-lg bg-white" />
          ) : text != null ? (
            <div>
              {truncated ? (
                <p className="mb-3 text-sm text-slate-400">
                  Mostro solo l&apos;inizio del file. Il resto si scarica con Scarica.
                </p>
              ) : null}
              <pre className="max-h-[75vh] overflow-auto rounded-lg bg-slate-950 p-4 text-sm whitespace-pre-wrap text-slate-100">
                {text || "File vuoto."}
              </pre>
            </div>
          ) : (
            <p className="text-sm text-slate-300">
              Questo formato non si apre nell&apos;anteprima. Usa Scarica per vederlo sul computer.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
