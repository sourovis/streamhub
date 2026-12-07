import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Streamhub | Stories worth staying in for",
  description:
    "Discover movies and series picked for your next great night in.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full scroll-smooth antialiased">
      <body className="m-0 flex min-h-full flex-col bg-background font-sans text-foreground antialiased">{children}</body>
    </html>
  );
}
