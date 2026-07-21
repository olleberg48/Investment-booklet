import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Investeringsbok",
  description: "Personal investment research & portfolio analysis",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
