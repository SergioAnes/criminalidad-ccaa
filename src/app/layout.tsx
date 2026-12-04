import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const cuerpo = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--f-body", display: "swap" });
const titulos = Space_Grotesk({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--f-display", display: "swap" });

const descripcion = "Datos oficiales de criminalidad y condenas en las 17 comunidades autónomas (y Ceuta y Melilla aparte): Ministerio del Interior e INE, con cada cifra, su fuente y sus cambios de serie.";

export const metadata: Metadata = {
  metadataBase: new URL("https://criminalidad-ccaa.vercel.app"),
  title: "Criminalidad por comunidades",
  description: descripcion,
  // Vista previa al compartir el enlace. Imagen: public/og.png (1200x630), generada por scripts/generar_og.py con los datos.
  openGraph: {
    title: "Criminalidad por comunidades: datos oficiales", description: descripcion, url: "/", siteName: "Criminalidad por comunidades",
    locale: "es_ES", type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Mapa de España con las infracciones penales registradas por 1.000 habitantes en cada comunidad" }],
  },
  twitter: { card: "summary_large_image", title: "Criminalidad por comunidades: datos oficiales", description: descripcion, images: ["/og.png"] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${cuerpo.variable} ${titulos.variable}`}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
