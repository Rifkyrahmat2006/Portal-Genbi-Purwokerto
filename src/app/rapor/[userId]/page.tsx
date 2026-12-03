import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/security-helpers";
import { PrintableRaporClient } from "@/components/rapor/PrintableRaporClient";

export const metadata: Metadata = {
  title: "Rapor Evaluasi Keaktifan",
};

interface RaporPageProps {
  params: Promise<{ userId: string }>;
}

async function RaporContentLoader({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  await connection();
  const { userId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: callerProfile } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !callerProfile ||
    callerProfile.status === "pending" ||
    callerProfile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  const isCallerAdmin =
    callerProfile.status === "active" &&
    (callerProfile.role === "admin" || callerProfile.role === "super_admin");

  if (user.id !== userId && !isCallerAdmin) {
    redirect("/dashboard");
  }

  if (!isValidUuid(userId)) {
    redirect("/dashboard");
  }

  const [memberRes, scoreRes, configRes, ketuaRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase
      .from("v_member_scores")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("scoring_configs")
      .select("*")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("full_name, nim")
      .eq("status", "active")
      .ilike("full_name", "%Nur Utami Maulida%")
      .limit(1)
      .maybeSingle(),
  ]);

  if (!memberRes.data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-lg font-bold text-bi-navy">
            Data Anggota Tidak Ditemukan
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Rapor evaluasi tidak dapat dimuat karena profil anggota tidak
            tersedia.
          </p>
          <Link
            href={isCallerAdmin ? "/admin/rapor" : "/profil"}
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white"
          >
            Kembali
          </Link>
        </div>
      </div>
    );
  }

  const printedDateLabel = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  const backHref =
    isCallerAdmin && user.id !== userId ? "/admin/rapor" : "/profil";

  return (
    <PrintableRaporClient
      member={memberRes.data}
      score={scoreRes.data ?? null}
      scoringConfig={
        configRes.data ?? {
          id: "default",
          period_name: "2026/2027",
          is_active: true,
          weight_attendance: 0.4,
          weight_medsos: 0.3,
          weight_achievement: 0.2,
          weight_participation: 0.1,
          target_medsos_reports: 12,
          created_at: "",
          updated_at: "",
        }
      }
      ketua={{
        full_name: "Nur Utami Maulida",
        nim: ketuaRes.data?.nim ?? null,
      }}
      printedDateLabel={printedDateLabel}
      backHref={backHref}
    />
  );
}

export default function RaporUserPage({ params }: RaporPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[210mm] space-y-4 p-6">
          <div className="h-12 animate-pulse rounded-xl bg-slate-200/70" />
          <div className="h-[600px] animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <RaporContentLoader params={params} />
    </Suspense>
  );
}

