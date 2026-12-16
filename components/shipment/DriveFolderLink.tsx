import { driveHref } from "@/lib/drive-url";

/** Icona della cartella Google Drive. Compare solo se il link è stato salvato. */
export function DriveFolderLink({ url, size = "md" }: { url: string; size?: "sm" | "md" }) {
  const href = driveHref(url);
  if (!href) return null;
  const box = size === "sm" ? "h-8 w-8" : "h-12 w-12";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Apri la cartella Google Drive"
      title="Apri la cartella Google Drive"
      className="inline-flex shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
      onClick={(event) => event.stopPropagation()}
    >
      <img src="/google-drive.png" alt="" className={`${box} object-contain`} />
    </a>
  );
}
