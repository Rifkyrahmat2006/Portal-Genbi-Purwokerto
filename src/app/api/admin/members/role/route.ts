import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

const ALLOWED_ROLES: UserRole[] = ["member", "admin", "super_admin"];

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sesi login tidak ditemukan." },
        { status: 401 }
      );
    }

    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("id, role, status")
      .eq("id", user.id)
      .maybeSingle();

    if (
      !callerProfile ||
      callerProfile.status !== "active" ||
      callerProfile.role !== "super_admin"
    ) {
      return NextResponse.json(
        { error: "Hanya Super Admin aktif yang diizinkan mengubah role anggota." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      memberId?: unknown;
      role?: unknown;
    };

    const memberId = typeof body.memberId === "string" ? body.memberId : "";
    const nextRole = typeof body.role === "string" ? body.role : "";

    if (!memberId || !ALLOWED_ROLES.includes(nextRole as UserRole)) {
      return NextResponse.json(
        { error: "Parameter anggota atau role tidak valid." },
        { status: 400 }
      );
    }

    if (memberId === user.id && nextRole !== "super_admin") {
      return NextResponse.json(
        {
          error:
            "Anda tidak dapat menurunkan role Super Admin milik akun Anda sendiri.",
        },
        { status: 400 }
      );
    }

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ role: nextRole as UserRole })
      .eq("id", memberId)
      .select("id, role")
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Gagal memperbarui role anggota." },
        { status: 400 }
      );
    }

    return NextResponse.json({ member: updated }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses perubahan role." },
      { status: 500 }
    );
  }
}

