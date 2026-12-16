"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getSupabase } from "@/lib/supabase/browser";
import { deleteInfoCard, getInfoCards, upsertInfoCard } from "@/lib/supabase/info-cards";
import type { InfoCard } from "@/lib/info";

interface InfoApi {
  cards: InfoCard[];
  ready: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  save: (card: InfoCard) => Promise<InfoCard>;
  remove: (id: string) => Promise<void>;
}

const InfoContext = createContext<InfoApi | null>(null);

export function InfoProvider({ children }: { children: ReactNode }) {
  const [cards, setCards] = useState<InfoCard[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await getInfoCards();
      setCards(next);
      setError(null);
    } catch {
      setError("Info Utili non è raggiungibile. Riprova tra poco.");
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void refresh();
    const channel = getSupabase()
      .channel("info_cards")
      .on("postgres_changes", { event: "*", schema: "public", table: "info_cards" }, () => {
        if (!cancelled) void refresh();
      })
      .subscribe();
    return () => {
      cancelled = true;
      void getSupabase().removeChannel(channel);
    };
  }, [refresh]);

  const save = useCallback(async (card: InfoCard) => {
    const saved = await upsertInfoCard(card);
    setCards((current) => {
      const without = current.filter((item) => item.id !== saved.id);
      return [...without, saved].sort((left, right) =>
        left.name.localeCompare(right.name, "it", { sensitivity: "base" }),
      );
    });
    return saved;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteInfoCard(id);
    setCards((current) => current.filter((item) => item.id !== id));
  }, []);

  const value = useMemo(
    () => ({ cards, ready, error, refresh, save, remove }),
    [cards, ready, error, refresh, save, remove],
  );

  return <InfoContext.Provider value={value}>{children}</InfoContext.Provider>;
}

export function useInfo(): InfoApi {
  const value = useContext(InfoContext);
  if (!value) throw new Error("useInfo va usato dentro InfoProvider.");
  return value;
}
