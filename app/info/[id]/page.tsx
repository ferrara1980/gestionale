import type { Metadata } from "next";
import { InfoDetail } from "@/components/info/InfoEditor";

export const metadata: Metadata = {
  title: "Scheda Info Utili",
};

export default async function InfoCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InfoDetail id={id} />;
}
