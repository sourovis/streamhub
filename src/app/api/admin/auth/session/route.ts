import { getCurrentStaff } from "@/lib/admin/auth";

export async function GET() {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "Authentication required." }, { status: 401 });
  return Response.json({
    id: staff.id,
    email: staff.email,
    name: staff.name,
    role: staff.role,
    permissions: staff.permissions,
  });
}
