import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Entrelíneas", template: "%s · Entrelíneas" },
  description: "Lee y traduce tus libros EPUB sin perder su formato. Todo ocurre en tu dispositivo.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Se aplica antes de pintar para que el modo oscuro no parpadee en claro.
const themeScript = `try{document.documentElement.dataset.theme=JSON.parse(localStorage.getItem("preferences")||"{}").theme||"light"}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
