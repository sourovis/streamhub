"use client";

import Link from "next/link";
import { useState } from "react";
import { posterUrl } from "@/lib/catalog/images";
import type { Movie } from "@/lib/catalog/types";

function StarIcon() {
  return <svg className="h-[13px] w-[13px] fill-[#e6c172]" viewBox="0 0 20 20" aria-hidden="true"><path d="m10 1.8 2.45 5 5.52.8-3.99 3.9.94 5.51L10 14.41l-4.92 2.6.94-5.51-4-3.9 5.53-.8z" /></svg>;
}

function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center font-bold text-[#f7f6fc] no-underline ${small ? "gap-[7px] text-[15px] tracking-[-0.7px]" : "gap-[10px] text-[21px] tracking-[-0.9px] max-md:text-[19px] max-[380px]:gap-[7px] max-[380px]:text-[17px]"}`}>
      <span className={`grid rotate-[-8deg] place-items-center bg-gradient-to-br from-[#e7d3ae] to-[#a8804a] ${small ? "h-5 w-5 rounded-md" : "h-[25px] w-[25px] rounded-lg"}`}><span className={`ml-0.5 h-0 w-0 rotate-[8deg] border-y-transparent border-l-white ${small ? "border-y-[5px] border-l-[7px]" : "border-y-[6px] border-l-[9px]"}`} /></span>
      <span>stream<span className="text-[#ddb980]">hub</span></span>
    </span>
  );
}

export default function MovieDetail({ movie, recommendations }: { movie: Movie; recommendations: Movie[] }) {
  const [saved, setSaved] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="min-h-screen overflow-hidden">
      <header className="relative z-[3] flex h-[76px] items-center gap-[38px] border-b border-white/[0.055] bg-[#090b12] px-[6.1%] max-[1000px]:gap-[22px] max-md:h-16 max-md:gap-3 max-md:px-[5%] max-[380px]:gap-[9px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand /></Link>
        <nav className={`flex h-full shrink-0 items-stretch gap-7 max-[1000px]:gap-[19px] ${menuOpen ? "max-md:absolute max-md:top-[63px] max-md:right-0 max-md:left-0 max-md:z-[4] max-md:flex max-md:flex-col max-md:items-stretch max-md:gap-0 max-md:border-b max-md:border-white/10 max-md:bg-[#0c0e16] max-md:px-[5%] max-md:pt-2 max-md:pb-[13px] max-md:shadow-xl" : "max-md:hidden"}`} aria-label="Main navigation">
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/">Home</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-white no-underline after:absolute after:right-0 after:bottom-[-1px] after:left-0 after:h-0.5 after:bg-[#ddb980] after:content-[''] max-md:min-h-[42px] max-md:after:right-auto max-md:after:bottom-[7px] max-md:after:w-[22px]" href="/movies" aria-current="page">Movies</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/series">Series</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/#my-list">My List</Link>
        </nav>
        <Link className="ml-auto inline-flex items-center gap-2 text-[11px] text-[#b6b3ae] no-underline transition hover:text-[#ddb980] max-md:hidden" href="/movies">All movies <span className="text-[#ddb980]" aria-hidden="true">↗</span></Link>
        <button className="hidden h-[22px] w-[22px] shrink-0 place-items-center bg-transparent p-0 max-md:grid" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <svg className="h-[19px] w-[19px] fill-none stroke-current stroke-[1.8]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <button className="h-[33px] w-[33px] shrink-0 rounded-full border border-white/20 bg-gradient-to-br from-[#51447b] to-[#272338] text-xs font-bold text-[#e6deff] max-md:h-[30px] max-md:w-[30px]" type="button" aria-label="Your profile">S</button>
      </header>

      <section className="relative flex h-[min(690px,67vw)] min-h-[590px] items-center overflow-hidden bg-[#11131a] bg-cover bg-[center_42%] max-[1000px]:h-[65vw] max-[1000px]:min-h-[560px] max-md:h-[102vw] max-md:min-h-[570px] max-md:max-h-[690px] max-md:items-end max-md:bg-[58%_center]" style={{ backgroundImage: `url("${posterUrl(movie.image, 1800)}")` }} aria-labelledby="movie-title">
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#090b12_0%,rgba(9,11,18,0.94)_27%,rgba(9,11,18,0.68)_52%,rgba(9,11,18,0.1)_100%),linear-gradient(0deg,#090b12_0%,rgba(9,11,18,0.3)_18%,transparent_58%)] max-md:bg-[linear-gradient(90deg,rgba(9,11,18,0.46),rgba(9,11,18,0.05)),linear-gradient(0deg,#090b12_0%,rgba(9,11,18,0.91)_27%,rgba(9,11,18,0.07)_95%)]" />
        <div className="relative z-[1] ml-[9.5%] w-[min(610px,56%)] animate-rise-in max-[1000px]:w-[61%] max-md:mb-[57px] max-md:ml-[6%] max-md:w-[88%]">
          <div className="mb-[37px] flex items-center gap-[10px] text-[8px] font-semibold tracking-[1.6px] text-white/50 max-md:mb-[22px]">
            <Link className="text-[#ddb980] no-underline hover:text-[#f0d7ae]" href="/movies">MOVIES</Link><span>/</span><span>{movie.category.toUpperCase()}</span>
          </div>
          <span className="text-[9px] font-bold tracking-[2px] text-[#e3c697]">{movie.tag ?? "A STREAMHUB FILM"}</span>
          <h1 id="movie-title" className="mt-[13px] mb-[6px] max-w-[700px] font-serif text-[clamp(52px,7vw,86px)] font-normal leading-none tracking-[-3.4px] text-[#f5f2eb] max-md:text-[clamp(49px,11vw,71px)] max-md:tracking-[-2px]">{movie.title}</h1>
          <p className="mt-3 mb-[18px] text-[9px] font-semibold tracking-[2.5px] text-[#c6b8a5]">{movie.tagline}</p>
          <div className="flex items-center gap-[13px] text-[11px] text-[#d2cfc8] max-[380px]:gap-2 max-[380px]:text-[10px]">
            <span className="font-bold text-[#a9e6c1]">98% for you</span><span>{movie.year}</span><span className="inline-flex items-center gap-1 text-[#e2d6be]"><StarIcon /> {movie.rating}</span><span>{movie.runtime}</span>
            <span className="rounded-[2px] border border-white/30 px-[5px] py-[3px] text-[8px] font-bold tracking-wide text-[#ece9e1]">4K UHD</span>
          </div>
          <p className="mt-[19px] mb-[22px] max-w-[455px] text-xs leading-[1.85] text-[#c3c0bd] max-md:mt-[13px] max-md:mb-[18px] max-md:max-w-[470px] max-md:text-[11px]">{movie.synopsis}</p>
          <div className="flex items-center gap-[21px] max-[380px]:gap-[13px]">
            <Link className="inline-flex min-h-[43px] items-center gap-[9px] rounded-[5px] bg-[#e9d4b0] px-[14px] text-[11px] font-semibold text-[#17130e] no-underline transition hover:bg-[#f5e3c4]" href={`/watch/movie/${encodeURIComponent(movie.id)}`}>
              <span className="h-0 w-0 border-y-[5px] border-y-transparent border-l-[7px] border-l-current" /> Watch now
            </Link>
            <button className={`inline-flex min-h-[43px] items-center gap-[9px] rounded-[5px] border border-[#ddb980]/50 bg-[#ddb980]/15 px-[14px] text-[11px] font-semibold text-[#efd5ac] transition hover:bg-[#e5c99d] hover:text-[#17130e] ${saved ? "bg-[#e5c99d] text-[#17130e]" : ""}`} type="button" onClick={() => setSaved((current) => !current)}><span className="text-base font-normal">{saved ? "✓" : "+"}</span>{saved ? "Added to My List" : "Add to My List"}</button>
            <a className="inline-flex items-center gap-[7px] text-[10px] text-[#ddd9d2] no-underline transition hover:text-[#efd5ac]" href="#movie-story">Discover the story <span className="text-[#d8b786]" aria-hidden="true">↓</span></a>
          </div>
        </div>
        <div className="absolute right-[6.1%] bottom-9 flex items-center gap-[11px] text-[8px] tracking-[1.2px] text-white/55 max-md:right-[6%] max-md:bottom-[22px]"><span className="text-[#e5cfad]">STREAMHUB FILM</span><i className="h-px w-6 bg-white/35" />{String(movie.id).padStart(2, "0")}</div>
      </section>

      <section className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1.5fr)_minmax(220px,0.7fr)] gap-[clamp(50px,10vw,150px)] px-[6.1%] pt-[66px] pb-[70px] max-md:grid-cols-1 max-md:gap-[27px] max-md:px-[6%] max-md:pt-[42px] max-md:pb-[46px]" id="movie-story">
        <div>
          <p className="mb-[14px] text-[8px] font-bold tracking-[2px] text-[#b79b72]">THE STORY</p>
          <h2 className="m-0 font-serif text-[clamp(31px,4vw,45px)] font-normal leading-[1.16] tracking-[-0.8px] text-[#f1eee8] max-md:text-[34px]">Every story begins<br />with <em className="text-[#c6a980]">a moment.</em></h2>
          <p className="mt-[17px] max-w-[515px] text-xs leading-[1.85] text-[#b8b7bd]">{movie.synopsis}</p>
          <p className="mt-[10px] max-w-[515px] text-[11px] leading-[1.85] text-[#85858e]">Settle in for a {movie.runtime} {movie.category.toLowerCase()} experience, selected for your next great movie night.</p>
        </div>
        <aside className="self-center border-t border-white/10 max-md:w-full" aria-label="Movie information">
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#85858e]">GENRE</span><strong className="text-right text-[10px] font-medium text-[#e5e2dc]">{movie.category}</strong></div>
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#85858e]">RELEASE YEAR</span><strong className="text-right text-[10px] font-medium text-[#e5e2dc]">{movie.year}</strong></div>
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#85858e]">RUN TIME</span><strong className="text-right text-[10px] font-medium text-[#e5e2dc]">{movie.runtime}</strong></div>
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#85858e]">STREAMHUB RATING</span><strong className="inline-flex items-center gap-[5px] text-right text-[10px] font-medium text-[#e4d7bf]"><StarIcon /> {movie.rating} <small className="text-[8px] text-[#88878d]">/ 10</small></strong></div>
        </aside>
      </section>

      <section className="border-t border-white/[0.08] bg-[radial-gradient(ellipse_at_75%_0%,rgba(166,131,80,0.045),transparent_38%),#0b0d13] px-[6.1%] pt-[37px] pb-16 max-md:px-[5%] max-md:pt-[30px] max-md:pb-12" aria-labelledby="more-movies-title">
        <div className="mx-auto mb-[19px] flex max-w-[1300px] items-end justify-between gap-5">
          <div><p className="mb-[7px] text-[8px] font-bold tracking-[2px] text-[#b79b72]">KEEP EXPLORING</p><h2 id="more-movies-title" className="m-0 font-serif text-[25px] font-normal text-[#eeece7] max-md:text-[22px]">More stories for you</h2></div>
          <Link className="mb-0.5 text-[10px] text-[#c4a97e] no-underline hover:text-[#f0d5aa]" href="/movies">View all movies <span aria-hidden="true">→</span></Link>
        </div>
        <div className="mx-auto grid max-w-[1300px] grid-cols-4 gap-4 max-[1000px]:gap-3 max-md:grid-cols-2 max-md:gap-x-3 max-md:gap-y-[18px]">
          {recommendations.map((recommendation, index) => (
            <Link className="group min-w-0 text-inherit no-underline" href={`/movies/${recommendation.id}`} key={recommendation.id}>
              <div className="relative aspect-[1.3/1] overflow-hidden rounded bg-[#161820] bg-cover bg-center transition duration-200 group-hover:-translate-y-[3px] group-hover:brightness-110 max-md:aspect-[1.22/1]" style={{ backgroundImage: `url("${posterUrl(recommendation.image, 600)}")` }}>
                <span className="absolute top-[9px] left-[10px] text-[8px] font-bold tracking-[1px] text-white [text-shadow:0_1px_5px_rgba(0,0,0,0.7)]">{String(index + 1).padStart(2, "0")}</span>
                <span className="absolute right-[9px] bottom-[9px] grid h-[26px] w-[26px] place-items-center rounded-full border border-white/60 bg-[#0a0a0d]/35 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">↗</span>
              </div>
              <div className="flex items-center justify-between gap-2 px-px pt-[9px] max-md:items-start max-md:flex-col max-md:gap-1">
                <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-medium text-[#e4e1db]">{recommendation.title}</strong>
                <span className="shrink-0 text-[8px] text-[#85848b]">{recommendation.category} <i className="mx-1 inline-block h-0.5 w-0.5 rounded-full bg-[#77767d] align-middle" /> {recommendation.year}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <footer className="flex min-h-[76px] items-center gap-[22px] border-t border-white/[0.08] px-[6.1%] text-[8px] tracking-[1px] text-[#777780] max-md:min-h-[68px] max-md:gap-3 max-md:px-[5%] max-md:text-[7px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand small /></Link><span className="max-md:hidden">MADE FOR THE LOVE OF A GOOD STORY</span><span className="ml-auto">© 2025 STREAMHUB</span>
      </footer>
    </main>
  );
}
