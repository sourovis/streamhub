"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminSetupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ setupToken: "", name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create the initial account.");
      router.replace("/admin");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the initial account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#080c11] px-5 py-10 text-[#e8edf1]">
      <section className="w-full max-w-117.5 rounded-2xl border border-white/10 bg-[#10171e] p-8 shadow-2xl">
        <Link className="text-sm font-bold tracking-tight text-[#d9f6e9]" href="/">STREAMHUB / ADMIN</Link>
        <p className="mt-8 text-[10px] font-semibold tracking-[2px] text-[#77c7a8]">ONE-TIME INITIALIZATION</p>
        <h1 className="mt-2 text-3xl font-semibold">Create Super Admin</h1>
        <p className="mt-2 text-sm leading-6 text-[#9ba7ae]">Requires the server-only <code>ADMIN_SETUP_TOKEN</code>. Setup closes automatically after the first account is created.</p>
        <form className="mt-7 space-y-4" onSubmit={submit}>
          <label className="block text-xs font-medium text-[#cbd3d9]">Setup token<input className="mt-2 w-full rounded-lg border border-white/10 bg-[#0a1015] px-3 py-3 text-sm text-white outline-none focus:border-[#61c9a9]" type="password" autoComplete="off" required maxLength={256} value={form.setupToken} onChange={(event) => setForm({ ...form, setupToken: event.target.value })} /></label>
          <label className="block text-xs font-medium text-[#cbd3d9]">Display name<input className="mt-2 w-full rounded-lg border border-white/10 bg-[#0a1015] px-3 py-3 text-sm text-white outline-none focus:border-[#61c9a9]" autoComplete="name" required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="block text-xs font-medium text-[#cbd3d9]">Email<input className="mt-2 w-full rounded-lg border border-white/10 bg-[#0a1015] px-3 py-3 text-sm text-white outline-none focus:border-[#61c9a9]" type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
          <label className="block text-xs font-medium text-[#cbd3d9]">Password (12+ characters)<input className="mt-2 w-full rounded-lg border border-white/10 bg-[#0a1015] px-3 py-3 text-sm text-white outline-none focus:border-[#61c9a9]" type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
          {error && <p className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">{error}</p>}
          <button className="w-full rounded-lg bg-[#c9f3df] px-4 py-3 text-sm font-semibold text-[#10231a] transition hover:bg-white disabled:opacity-60" type="submit" disabled={busy}>{busy ? "Creating account..." : "Create account"}</button>
        </form>
        <p className="mt-6 text-center text-xs text-[#8d9aa2]"><Link className="text-[#8fe0c0] underline underline-offset-4" href="/admin/login">Return to staff sign in</Link></p>
      </section>
    </main>
  );
}
