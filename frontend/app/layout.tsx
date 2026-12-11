import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Inventario | Blancos y Confecciones",
  description: "Administración de productos y existencias de Blancos y Confecciones.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
