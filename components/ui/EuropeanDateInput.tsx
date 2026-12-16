"use client";

import { useEffect, useRef, useState } from "react";
import { inputClass } from "@/components/ui/Field";
import { formatEuropeanDate, maskEuropeanDate, parseEuropeanDate } from "@/lib/utils";

interface EuropeanDateInputProps {
  id: string;
  /** YYYY-MM-DD, stringa vuota, oppure testo incompleto mentre si scrive. */
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  required?: boolean;
  /** Nei filtri, una data impossibile torna all'ultimo valore valido. */
  revertInvalid?: boolean;
}

function toDisplay(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatEuropeanDate(value);
  return value;
}

/**
 * Il campo nativo `type="date"` mostra mese/giorno/anno se il dispositivo è in inglese.
 * Qui la data si scrive e si legge sempre come gg/mm/aaaa.
 */
export function EuropeanDateInput({
  id,
  value,
  onChange,
  invalid,
  required,
  revertInvalid,
}: EuropeanDateInputProps) {
  const [text, setText] = useState(() => toDisplay(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(toDisplay(value));
  }, [value]);

  return (
    <input
      id={id}
      value={text}
      inputMode="numeric"
      autoComplete="off"
      placeholder="gg/mm/aaaa"
      maxLength={10}
      required={required}
      aria-invalid={invalid || undefined}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        if (text.trim() === "") {
          setText("");
          onChange("");
          return;
        }
        const iso = parseEuropeanDate(text);
        if (iso) {
          setText(formatEuropeanDate(iso));
          onChange(iso);
          return;
        }
        if (revertInvalid) setText(toDisplay(value));
        else onChange(text.trim());
      }}
      onChange={(event) => {
        const masked = maskEuropeanDate(event.target.value);
        setText(masked);
        if (masked === "") onChange("");
        else onChange(parseEuropeanDate(masked) ?? masked);
      }}
      className={inputClass(Boolean(invalid))}
    />
  );
}
