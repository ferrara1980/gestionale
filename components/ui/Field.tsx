import type { ReactNode } from "react";

interface FieldProps {
  label: string;
  htmlFor: string;
  children: ReactNode;
  error?: string;
  hint?: string;
  required?: boolean;
}

export function Field({ label, htmlFor, children, error, hint, required }: FieldProps) {
  return (
    <div data-invalid={error ? "true" : undefined}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-100">
        {label}
        {required ? (
          <span className="ml-1 text-emerald-300" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-rose-300" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

export function inputClass(invalid = false): string {
  return [
    "w-full rounded-xl border bg-slate-950/50 px-3.5 py-2.5 text-sm text-slate-100 shadow-inner shadow-black/10",
    "placeholder:text-slate-500 outline-none transition",
    "focus:border-blue-400 focus:ring-4 focus:ring-blue-500/20",
    invalid ? "border-rose-400" : "border-slate-700 hover:border-slate-500",
  ].join(" ");
}
