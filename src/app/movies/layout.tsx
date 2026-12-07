import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Movies | Streamhub",
  description:
    "Browse the Streamhub movie collection, discover new favorites, and find a film for every mood.",
};

export default function MoviesLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
