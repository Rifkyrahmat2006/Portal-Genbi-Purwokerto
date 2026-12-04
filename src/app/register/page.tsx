import { Suspense } from "react";
import { connection } from "next/server";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getCatalog } from "@/server/services/campus";

async function RegisterLoader() {
  await connection();
  return <RegisterForm catalog={await getCatalog()} />;
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen animate-pulse bg-[#F8FAFC]" />}>
      <RegisterLoader />
    </Suspense>
  );
}
