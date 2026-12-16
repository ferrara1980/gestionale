import type { Metadata, Viewport } from "next";
import { Sora, Source_Sans_3 } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import { themeBootScript } from "@/lib/theme";
import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-sora",
  display: "swap",
});

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-source",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Gestionale Deposito",
    template: "%s · Gestionale Deposito",
  },
  description:
    "Registro condiviso delle spedizioni e dei carichi in uscita dal deposito.",
  applicationName: "Gestionale Deposito",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1220",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" suppressHydrationWarning>
      <body className={`${sora.variable} ${sourceSans.variable} font-sans antialiased`}>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
