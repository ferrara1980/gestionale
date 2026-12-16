import { linkify } from "@/lib/linkify";

const linkClass =
  "text-blue-300 underline decoration-blue-300/60 underline-offset-2 break-words hover:text-blue-200";

/** Mostra il testo e rende cliccabili le email e i siti che contiene. */
export function LinkedText({ text }: { text: string }) {
  return linkify(text).map((part, index) =>
    part.href ? (
      <a
        key={index}
        href={part.href}
        className={linkClass}
        target={part.external ? "_blank" : undefined}
        rel={part.external ? "noopener noreferrer" : undefined}
      >
        {part.text}
      </a>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}
