"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CardBanner } from "@/components/info/CardBanner";
import { DriveFolderLink } from "@/components/shipment/DriveFolderLink";
import { FileList } from "@/components/shipment/FileList";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field, inputClass } from "@/components/ui/Field";
import { IconPlus, IconUpload } from "@/components/ui/icons";
import { useToast } from "@/components/ui/ToastProvider";
import { MAX_FILE_BYTES, MAX_FILE_MB } from "@/lib/constants";
import {
  INFO_KINDS,
  INFO_KIND_DOT,
  INFO_KIND_LABEL,
  bannerFileError,
  blankSite,
  contactKind,
  emptyInfoErrors,
  hasInfoErrors,
  normalizeInfoCard,
  validateInfoCard,
  type InfoCard,
  type InfoKind,
} from "@/lib/info";
import { isNetworkError } from "@/lib/network-error";
import type { Attachment } from "@/lib/types";
import { deleteStoredAttachment, uploadAttachmentFile } from "@/lib/upload-attachment";

export function InfoForm({
  initial,
  saving,
  onSubmit,
  onCancel,
}: {
  initial: InfoCard;
  saving: boolean;
  onSubmit: (card: InfoCard, bannerFile: File | null, removeBanner: boolean) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState(emptyInfoErrors);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [readingFiles, setReadingFiles] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const attachmentRef = useRef<HTMLInputElement>(null);
  const savedRef = useRef(false);
  const uploadedRef = useRef<string[]>([]);
  const serverFileIds = useRef(new Set(initial.files.map((file) => file.id)));
  const toast = useToast();
  const formId = "info-scheda";
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(initial) || bannerFile !== null || removeBanner;

  useEffect(() => {
    if (!bannerFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(bannerFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [bannerFile]);

  useEffect(() => {
    return () => {
      if (savedRef.current) return;
      for (const id of uploadedRef.current) void deleteStoredAttachment(id);
    };
  }, []);

  function requestCancel() {
    if (dirty) setConfirmCancel(true);
    else onCancel();
  }

  function updateKind(kind: InfoKind) {
    setDraft((current) => ({
      ...current,
      kind,
      sites: contactKind(kind) && current.sites.length === 0 ? [blankSite()] : current.sites,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validateInfoCard(draft);
    setErrors(nextErrors);
    if (hasInfoErrors(nextErrors)) return;
    const normalized = normalizeInfoCard(draft);
    setDraft(normalized);
    savedRef.current = true;
    try {
      await onSubmit(normalized, bannerFile, removeBanner);
    } catch {
      savedRef.current = false;
    }
  }

  async function addFiles(list: File[]) {
    if (list.length === 0 || saving) return;
    setReadingFiles(true);
    const accepted: Attachment[] = [];
    try {
      for (const file of list) {
        if (file.size > MAX_FILE_BYTES) {
          toast.error(`«${file.name}» supera ${MAX_FILE_MB} MB e non è stato aggiunto.`);
          continue;
        }
        if (file.size === 0) {
          toast.error("Il file è vuoto.");
          continue;
        }
        try {
          const stored = await uploadAttachmentFile(file);
          if (stored.dataUrl) {
            toast.error("Rete non disponibile. Riprova quando la connessione torna.");
            continue;
          }
          uploadedRef.current.push(stored.id);
          accepted.push(stored);
        } catch (error) {
          toast.error(
            isNetworkError(error)
              ? "Rete non disponibile. Riprova quando la connessione torna."
              : "Allegato non riuscito. Riprova.",
          );
        }
      }
      if (accepted.length > 0) {
        setDraft((current) => ({ ...current, files: [...current.files, ...accepted] }));
      }
    } finally {
      setReadingFiles(false);
    }
  }

  const actions = (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={requestCancel} disabled={saving}>
        Annulla
      </Button>
      <Button type="submit" form={formId} variant="primary" disabled={saving}>
        {saving ? "Salvataggio…" : "Salva scheda"}
      </Button>
    </div>
  );

  return (
    <>
      <form id={formId} onSubmit={(event) => void handleSubmit(event)} className="space-y-6" autoComplete="off">
        {actions}
        <section className="surface overflow-hidden rounded-2xl">
          <CardBanner
            path={removeBanner ? "" : draft.bannerPath}
            kind={draft.kind}
            previewUrl={previewUrl}
          />
          <div className="flex flex-wrap items-center gap-2 p-4">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                const problem = bannerFileError(file);
                setBannerMessage(problem);
                if (problem) return;
                setBannerFile(file);
                setRemoveBanner(false);
              }}
            />
            <Button size="sm" onClick={() => fileRef.current?.click()}>
              Inserisci banner
            </Button>
            {previewUrl || (!removeBanner && draft.bannerPath) ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setBannerFile(null);
                  setRemoveBanner(true);
                  setBannerMessage(null);
                }}
              >
                Rimuovi banner
              </Button>
            ) : null}
            <p className="text-xs text-slate-400">Immagine in cima alla scheda. Facoltativa, fino a 5 MB.</p>
            {bannerMessage ? (
              <p className="w-full text-xs text-rose-300" role="alert">
                {bannerMessage}
              </p>
            ) : null}
          </div>
        </section>

        <section className="surface rounded-2xl p-4 sm:p-6">
          <h2 className="section-title font-display text-lg font-semibold text-white">Tipo</h2>
          <div className="kind-tabs mt-3" role="radiogroup" aria-label="Tipo">
            {INFO_KINDS.map((kind) => {
              const selected = draft.kind === kind;
              return (
                <label key={kind} aria-pressed={selected} className="kind-tab cursor-pointer">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${INFO_KIND_DOT[kind]}`} aria-hidden="true" />
                  <input
                    type="radio"
                    name="tipo"
                    value={kind}
                    checked={selected}
                    onChange={() => updateKind(kind)}
                    className="sr-only"
                  />
                  {INFO_KIND_LABEL[kind]}
                </label>
              );
            })}
          </div>
          <div className="mt-4">
            <Field label="Nome" htmlFor={`${formId}-nome`} required error={errors.name}>
              <input
                id={`${formId}-nome`}
                value={draft.name}
                required
                aria-invalid={Boolean(errors.name)}
                onChange={(event) => {
                  setDraft((current) => ({ ...current, name: event.target.value }));
                  setErrors((current) => ({ ...current, name: undefined }));
                }}
                placeholder={contactKind(draft.kind) ? "Es. Albini e Pitigliani" : "Es. Password magazzino"}
                className={inputClass(Boolean(errors.name))}
              />
            </Field>
          </div>
        </section>

        {contactKind(draft.kind) ? (
          <>
            <SitesEditor draft={draft} errors={errors} setDraft={setDraft} setErrors={setErrors} />
            <section className="surface rounded-2xl p-4 sm:p-6">
              <Field label="Note" htmlFor={`${formId}-note`}>
                <textarea
                  id={`${formId}-note`}
                  rows={8}
                  value={draft.body}
                  onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
                  className={inputClass()}
                />
              </Field>
            </section>
          </>
        ) : (
          <section className="surface rounded-2xl p-4 sm:p-6">
            <Field
              label="GOOGLE DRIVE FOLDER"
              htmlFor={`${formId}-drive`}
              error={errors.driveUrl}
              hint="Link alla cartella. L'icona compare a destra del testo."
            >
              <input
                id={`${formId}-drive`}
                type="text"
                inputMode="url"
                value={draft.driveUrl}
                aria-invalid={Boolean(errors.driveUrl)}
                onChange={(event) => {
                  setDraft((current) => ({ ...current, driveUrl: event.target.value }));
                  setErrors((current) => ({ ...current, driveUrl: undefined }));
                }}
                placeholder="https://drive.google.com/..."
                autoComplete="off"
                className={inputClass(Boolean(errors.driveUrl))}
              />
            </Field>
            <div className="mt-4">
              <Field label="Testo" htmlFor={`${formId}-testo`} hint="Credenziali, note o testi da leggere.">
                <div className="flex items-start gap-3">
                  <textarea
                    id={`${formId}-testo`}
                    rows={8}
                    value={draft.body}
                    onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
                    className={`${inputClass()} min-w-0 flex-1`}
                  />
                  <DriveFolderLink url={draft.driveUrl} />
                </div>
              </Field>
            </div>
          </section>
        )}

        <section className="surface rounded-2xl p-4 sm:p-6">
          <h2 className="section-title font-display text-lg font-semibold text-white">Allegati</h2>
          <p className="mt-1 text-sm text-slate-400">
            PDF, immagini, Excel, Word e altri formati. Massimo {MAX_FILE_MB} MB per file.
          </p>
          <input
            ref={attachmentRef}
            type="file"
            multiple
            className="sr-only"
            disabled={readingFiles || saving}
            onChange={(event) => {
              const list = event.target.files;
              if (list) void addFiles(Array.from(list));
              event.target.value = "";
            }}
          />
          <div className="mt-4">
            <Button
              size="sm"
              onClick={() => attachmentRef.current?.click()}
              disabled={readingFiles || saving}
            >
              <IconUpload className="h-4 w-4" />
              {readingFiles ? "Caricamento…" : "Allega file"}
            </Button>
          </div>
          <div className="mt-4">
            <FileList
              files={draft.files}
              onDelete={(id) => {
                setDraft((current) => ({
                  ...current,
                  files: current.files.filter((file) => file.id !== id),
                }));
                if (serverFileIds.current.has(id)) return;
                uploadedRef.current = uploadedRef.current.filter((item) => item !== id);
                void deleteStoredAttachment(id);
              }}
            />
          </div>
        </section>
        {actions}
      </form>
      <ConfirmDialog
        open={confirmCancel}
        title="Abbandonare le modifiche?"
        message="Le modifiche di questa scheda non saranno salvate."
        confirmLabel="Abbandona"
        danger
        onClose={() => setConfirmCancel(false)}
        onConfirm={onCancel}
      />
    </>
  );
}

function SitesEditor({
  draft,
  errors,
  setDraft,
  setErrors,
}: {
  draft: InfoCard;
  errors: ReturnType<typeof emptyInfoErrors>;
  setDraft: (update: (current: InfoCard) => InfoCard) => void;
  setErrors: (update: (current: ReturnType<typeof emptyInfoErrors>) => ReturnType<typeof emptyInfoErrors>) => void;
}) {
  return (
    <section className="surface rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title font-display text-lg font-semibold text-white">Sedi</h2>
          <p className="text-sm text-slate-400">Puoi aggiungerne quante servono, sotto lo stesso nome.</p>
        </div>
        <Button
          size="sm"
          onClick={() => setDraft((current) => ({ ...current, sites: [...current.sites, blankSite()] }))}
        >
          <IconPlus className="h-4 w-4" />
          Aggiungi sede
        </Button>
      </div>
      <div className="mt-4 space-y-4">
        {draft.sites.map((site, index) => {
          const siteErrors = errors.sites[site.id] ?? {};
          return (
            <fieldset
              key={site.id}
              className={`rounded-xl border border-slate-700 p-4 ${
                index % 2 === 0 ? "bg-slate-900/45" : "bg-slate-800/60"
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <legend className="px-1 text-sm font-medium text-slate-200">Sede {index + 1}</legend>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      sites: current.sites.filter((item) => item.id !== site.id),
                    }))
                  }
                >
                  Rimuovi sede
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <SiteField
                  id={`${site.id}-sede`}
                  label="Sede"
                  value={site.sede}
                  onChange={(sede) => patch(setDraft, site.id, { sede })}
                />
                <SiteField
                  id={`${site.id}-note`}
                  label="Descrizione"
                  value={site.note}
                  onChange={(note) => patch(setDraft, site.id, { note })}
                />
                <SiteField
                  id={`${site.id}-referente`}
                  label="Referente"
                  value={site.contact}
                  onChange={(contact) => patch(setDraft, site.id, { contact })}
                />
                <div className="sm:col-span-2">
                  <SiteField
                    id={`${site.id}-indirizzo`}
                    label="Indirizzo"
                    value={site.address}
                    multiline
                    onChange={(address) => patch(setDraft, site.id, { address })}
                  />
                </div>
                <SiteField
                  id={`${site.id}-tel`}
                  label="Tel."
                  value={site.phone}
                  onChange={(phone) => patch(setDraft, site.id, { phone })}
                />
                <SiteField
                  id={`${site.id}-cell`}
                  label="Cell."
                  value={site.cell}
                  onChange={(cell) => patch(setDraft, site.id, { cell })}
                />
                <div className="space-y-3 sm:col-span-2">
                  {emailRows(site.emails).map((email, index) => {
                    const emailError = siteErrors.emails?.[index];
                    return (
                      <div key={`${site.id}-email-${index}`} className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                          <Field label="Email" htmlFor={`${site.id}-email-${index}`} error={emailError}>
                            <input
                              id={`${site.id}-email-${index}`}
                              type="email"
                              value={email}
                              aria-invalid={Boolean(emailError)}
                              onChange={(event) => {
                                const emails = emailRows(site.emails).slice();
                                emails[index] = event.target.value;
                                patch(setDraft, site.id, { emails });
                                setErrors((current) => ({
                                  ...current,
                                  sites: { ...current.sites, [site.id]: {} },
                                }));
                              }}
                              className={inputClass(Boolean(emailError))}
                            />
                          </Field>
                        </div>
                        {emailRows(site.emails).length > 1 ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              patch(setDraft, site.id, {
                                emails: emailRows(site.emails).filter((_, item) => item !== index),
                              });
                              setErrors((current) => ({
                                ...current,
                                sites: { ...current.sites, [site.id]: {} },
                              }));
                            }}
                          >
                            Rimuovi email
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
                  <Button
                    size="sm"
                    onClick={() =>
                      patch(setDraft, site.id, { emails: [...emailRows(site.emails), ""] })
                    }
                  >
                    <IconPlus className="h-4 w-4" />
                    Aggiungi email
                  </Button>
                </div>
              </div>
            </fieldset>
          );
        })}
        {draft.sites.length === 0 ? (
          <p className="text-sm text-slate-400">Nessuna sede. Usa Aggiungi sede per inserirne una.</p>
        ) : null}
      </div>
    </section>
  );
}

function emailRows(emails: string[]): string[] {
  return emails.length > 0 ? emails : [""];
}

function patch(
  setDraft: (update: (current: InfoCard) => InfoCard) => void,
  id: string,
  fields: Partial<InfoCard["sites"][number]>,
) {
  setDraft((current) => ({
    ...current,
    sites: current.sites.map((site) => (site.id === id ? { ...site, ...fields } : site)),
  }));
}

function SiteField({
  id,
  label,
  value,
  onChange,
  multiline = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}) {
  return (
    <Field label={label} htmlFor={id}>
      {multiline ? (
        <textarea
          id={id}
          rows={2}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClass()}
        />
      ) : (
        <input id={id} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass()} />
      )}
    </Field>
  );
}

