import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { canAdminCampus, isAdmin } from "@/server/guard";
import { getCampusRow } from "@/server/services/campus";
import { getActiveScoringConfig, getMemberScores } from "@/server/services/scores";
import { requireMember } from "@/server/session";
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
  const actor = await requireMember();
  const isCallerAdmin = isAdmin(actor);

  if ((actor.id !== userId && !isCallerAdmin) || !isValidUuid(userId)) {
    redirect("/dashboard");
  }

  const [member] = await db().select().from(profiles).where(eq(profiles.id, userId)).limit(1);
  // Admin kampus hanya boleh membuka rapor anggota kampusnya
  if (member && actor.id !== userId && !canAdminCampus(actor, member.campus_id)) {
    redirect("/dashboard");
  }

  const campusId = member?.campus_id ?? null;
  const [scores, config, campus] = await Promise.all([
    actor.status === "active" ? getMemberScores(campusId) : [],
    getActiveScoringConfig(campusId),
    getCampusRow(campusId),
  ]);
  // NIM ketua diambil bila namanya cocok dengan anggota aktif kampus tersebut
  const [ketua] = campus?.leader_name
    ? await db()
        .select({ nim: profiles.nim })
        .from(profiles)
        .where(and(eq(profiles.campus_id, campus.id), eq(profiles.full_name, campus.leader_name)))
        .limit(1)
    : [];

  if (!member) {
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
    isCallerAdmin && actor.id !== userId ? "/admin/rapor" : "/profil";

  return (
    <PrintableRaporClient
      member={member}
      score={scores.find((s) => s.user_id === userId) ?? null}
      scoringConfig={
        config ?? {
          id: "default",
          campus_id: campusId,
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
      campusId={campusId}
      ketua={{
        full_name: campus?.leader_name ?? "",
        nim: ketua?.nim ?? null,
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

