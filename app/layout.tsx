import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ThugPanel — Hosting Dashboard",
  description: "Kelola website dan server kamu dari satu dashboard hosting.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
