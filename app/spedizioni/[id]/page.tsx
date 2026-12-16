import type { Metadata } from "next";
import { ShipmentDetail } from "@/components/shipment/ShipmentDetail";

export const metadata: Metadata = {
  title: "Scheda spedizione",
};

export default async function SpedizionePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ShipmentDetail id={id} />;
}
