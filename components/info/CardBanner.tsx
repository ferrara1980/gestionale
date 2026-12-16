"use client";

import { useEffect, useState } from "react";
import { INFO_KIND_LABEL, type InfoKind } from "@/lib/info";
import { ATTACHMENT_BUCKET } from "@/lib/supabase/files";
import { getSupabase } from "@/lib/supabase/browser";

const BAR: Record<InfoKind, string> = {
  spedizioniere: "from-blue-700 to-cyan-500",
  removalist: "from-amber-600 to-orange-400",
  utilities: "from-emerald-700 to-teal-500",
};

/** Banner della scheda. Senza immagine resta una fascia colorata col tipo. */
export function CardBanner({
  path,
  kind,
  previewUrl,
  className = "h-32 sm:h-40",
}: {
  path: string;
  kind: InfoKind;
  previewUrl?: string | null;
  className?: string;
}) {
  const [remoteUrl, setRemoteUrl] = useState<string | null>(null);
  const shown = previewUrl || remoteUrl;

  useEffect(() => {
    if (!path || previewUrl) {
      setRemoteUrl(null);
      return;
    }
    let cancelled = false;
    let revoke = "";
    void (async () => {
      const downloaded = await getSupabase().storage.from(ATTACHMENT_BUCKET).download(path);
      if (cancelled || downloaded.error || !downloaded.data) return;
      revoke = URL.createObjectURL(downloaded.data);
      setRemoteUrl(revoke);
    })();
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [path, previewUrl]);

  return (
    <div className={`relative overflow-hidden bg-gradient-to-r ${BAR[kind]} ${className}`}>
      {shown ? (
        <img src={shown} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
      <span className="absolute bottom-2 left-3 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-xs font-semibold text-white">
        {INFO_KIND_LABEL[kind]}
      </span>
    </div>
  );
}
