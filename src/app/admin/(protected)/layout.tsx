import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentStaff } from "@/lib/admin/auth";
import AdminShell from "./shell";

export const instant = false;

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");
  return <Suspense fallback={<div className="min-h-screen bg-[#090e13]" />}><AdminShell staff={staff}>{children}</AdminShell></Suspense>;
}
