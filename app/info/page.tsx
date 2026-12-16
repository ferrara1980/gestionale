import type { Metadata } from "next";
import { InfoList } from "@/components/info/InfoList";

export const metadata: Metadata = {
  title: "Info Utili",
};

export default function InfoPage() {
  return <InfoList />;
}
