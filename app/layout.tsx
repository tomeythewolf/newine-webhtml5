import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Newine - Vino por Copa",
  description:
    "Premium wine dispensers de vino por copa. Conserva las botellas abiertas durante 21 dias.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
