import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Series | Streamhub",
  description:
    "Discover your next favorite series, browse episodes, and find a story worth staying for.",
};

export default function SeriesLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
