import { Suspense } from "react";
import { connection } from "next/server";
import { LoginForm } from "@/components/auth/LoginForm";
import type { SearchParams } from "@/components/shared/CampusFilter";
import { getGoogleNotice } from "@/lib/google-notices";
import { googleConfig } from "@/server/google-oauth";

async function LoginLoader({ searchParams }: { searchParams: SearchParams }) {
  // Konfigurasi Google dibaca saat permintaan, bukan saat build
  await connection();
  const notice = getGoogleNotice((await searchParams).google);
  return <LoginForm googleEnabled={googleConfig() !== null} notice={notice} />;
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="min-h-screen animate-pulse bg-[#F8FAFC]" />}>
      <LoginLoader searchParams={searchParams} />
    </Suspense>
  );
}
