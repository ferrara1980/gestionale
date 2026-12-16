"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SyncStatus } from "@/components/layout/SyncStatus";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useTheme } from "@/components/providers/ThemeProvider";
import { IconDownload, IconMoon, IconSun, IconUpload } from "@/components/ui/icons";
import { useShipments } from "@/components/providers/ShipmentsProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { decodeRegistry, StorageCorruptError } from "@/lib/storage";
import type { Shipment } from "@/lib/types";
import { embedAttachmentBodies } from "@/lib/upload-attachment";
import { plural, todayISO, downloadJson } from "@/lib/utils";

export function Header() {
  const { shipments, ready, corrupt, canWrite, syncStatus, pendingCount, replaceAll } = useShipments();
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const pathname = usePathname();
  const light = theme === "light";
  const fileRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [pendingImport, setPendingImport] = useState<Shipment[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  async function exportAll() {
    if (exporting) return;
    setExporting(true);
    try {
      const portable = await embedAttachmentBodies(shipments);
      downloadJson(`carichi-magazzino-${todayISO()}.json`, portable);
      toast.success("Esportazione JSON avviata.");
    } catch {
      toast.error("Esportazione non riuscita. Riprova.");
    } finally {
      setExporting(false);
    }
  }

  async function onImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      event.target.value = "";
      const decoded = decodeRegistry(text);
      setPendingImport(decoded.envelope.shipments);
    } catch (error) {
      if (error instanceof StorageCorruptError) {
        toast.error("Questo file non è un JSON di schede esportate.");
      } else {
        toast.error("Impossibile leggere il file.");
      }
    } finally {
      setImporting(false);
    }
  }

  async function confirmImport() {
    const next = pendingImport;
    if (!next || importing) return;
    setImporting(true);
    try {
      await replaceAll(next);
      setPendingImport(null);
      toast.success(
        next.length === 0
          ? "Registro aggiornato: il file non conteneva schede."
          : `${plural(next.length, "scheda importata", "schede importate")}.`,
      );
    } catch {
      toast.error("Importazione non riuscita. Riprova.");
    } finally {
      setImporting(false);
    }
  }

  useEffect(() => {
    const node = headerRef.current;
    if (!node) return;
    const apply = () => {
      document.documentElement.style.setProperty("--app-header-height", `${node.offsetHeight}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--app-header-height");
    };
  }, []);

  return (
    <header
      ref={headerRef}
      className="no-print sticky top-0 z-40 border-b border-slate-700/70 bg-slate-950/75 backdrop-blur-xl"
    >
      <a href="#contenuto" className="skip-link rounded-lg bg-blue-500 px-3 py-2 text-sm font-semibold text-slate-950">
        Vai al contenuto
      </a>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <img
            src="/logo-salbini.png"
            alt="Salbini"
            className="h-8 w-auto shrink-0 sm:h-9"
          />
          <span className="hidden min-w-0 border-l border-slate-700 pl-3 sm:block">
            <span className="block truncate font-display text-base leading-tight font-semibold tracking-tight text-white">
              Gestionale Deposito
            </span>
            <span className="block truncate text-xs text-slate-400">
              Registro spedizioni
            </span>
          </span>
        </Link>
        <nav aria-label="Sezioni" className="order-last mt-5 flex w-full items-center gap-2 pb-1">
          <SectionLink href="/" active={pathname === "/" || pathname.startsWith("/spedizioni")}>
            Spedizioni
          </SectionLink>
          <SectionLink href="/info" active={pathname.startsWith("/info")}>
            Info Utili
          </SectionLink>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <span className="mr-1">
            <SyncStatus status={syncStatus} pendingCount={pendingCount} />
          </span>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(event) => void onImportFile(event)}
          />
          <button
            type="button"
            className="icon-btn"
            onClick={() => fileRef.current?.click()}
            disabled={!ready || !canWrite || importing}
            aria-label="Importa JSON"
            title="Importa JSON"
          >
            <IconUpload className="h-4 w-4" />
            <span className="hidden lg:inline">Importa</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={exportAll}
            disabled={!ready || corrupt || exporting}
            aria-label="Esporta tutto in JSON"
            title="Esporta tutto in JSON"
          >
            <IconDownload className="h-4 w-4" />
            <span className="hidden lg:inline">Esporta</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-pressed={light}
            aria-label={light ? "Attiva il tema scuro" : "Attiva il tema chiaro"}
            title={light ? "Tema scuro" : "Tema chiaro"}
          >
            {light ? <IconMoon className="h-4 w-4" /> : <IconSun className="h-4 w-4" />}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              if (pendingCount > 0) {
                toast.info("Le modifiche in coda restano su questo browser e partono al prossimo accesso.");
              }
              void signOut().catch(() => toast.error("Uscita non riuscita. Riprova."));
            }}
            title={user?.email ?? "Esci"}
          >
            Esci
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={pendingImport != null}
        title="Importare le schede?"
        message={
          pendingImport
            ? `Il file contiene ${plural(pendingImport.length, "scheda", "schede")}. Il registro condiviso diventa questo elenco.`
            : ""
        }
        confirmLabel={importing ? "Importazione…" : "Importa"}
        cancelLabel="Annulla"
        danger
        onClose={() => {
          if (!importing) setPendingImport(null);
        }}
        onConfirm={() => void confirmImport()}
      />
    </header>
  );
}

function SectionLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className="nav-link">
      {children}
    </Link>
  );
}
