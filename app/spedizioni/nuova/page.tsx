import type { Metadata } from "next";
import { ShipmentCreate } from "@/components/shipment/ShipmentCreate";

export const metadata: Metadata = {
  title: "Nuova spedizione",
};

export default function NuovaSpedizionePage() {
  return <ShipmentCreate />;
}
