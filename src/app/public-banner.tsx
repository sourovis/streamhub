"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Banner = {
  id: string;
  title: string;
  description: string;
  image: string;
  mobileImage: string;
  ctaLabel: string;
  href: string;
};

export default function PublicBanner() {
  const [banner, setBanner] = useState<Banner | null>(null);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const mediaQuery = window.matchMedia("(max-width: 640px)");
    const updateViewport = () => setMobile(mediaQuery.matches);
    updateViewport();
    mediaQuery.addEventListener("change", updateViewport);
    void fetch("/api/public/banners", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Banner request failed with status ${response.status}`);
        const data = (await response.json()) as { items?: Banner[] };
        if (Array.isArray(data.items) && data.items[0]) setBanner(data.items[0]);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.error("[homepage] Could not load banners.", error);
      });
    return () => {
      controller.abort();
      mediaQuery.removeEventListener("change", updateViewport);
    };
  }, []);

  if (!banner) return null;
  return (
    <section className="relative mx-auto mt-5 flex min-h-[230px] w-[min(1500px,90%)] items-end overflow-hidden rounded-2xl bg-[#141b1f] bg-cover bg-center p-6 sm:min-h-[290px] sm:p-9" style={{ backgroundImage: `linear-gradient(90deg,rgba(5,10,12,.94),rgba(5,10,12,.35)),url("${mobile ? banner.mobileImage : banner.image}")` }} aria-label="Featured">
      <div className="relative z-[1] max-w-xl">
        <p className="text-[9px] font-semibold tracking-[2px] text-[#83dfbd]">FEATURED ON STREAMHUB</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">{banner.title}</h2>
        {banner.description && <p className="mt-2 max-w-lg text-xs leading-6 text-white/75">{banner.description}</p>}
        <Link className="mt-4 inline-flex rounded-lg bg-[#d6f5e6] px-4 py-2.5 text-xs font-semibold text-[#10231a] no-underline hover:bg-white" href={banner.href}>{banner.ctaLabel || "Explore"} →</Link>
      </div>
    </section>
  );
}
