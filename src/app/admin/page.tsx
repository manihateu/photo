import { Suspense } from "react";
import { connection } from "next/server";
import { isAdmin } from "@/lib/auth";
import AdminApp from "@/components/admin/AdminApp";

async function AdminPageContent() {
  await connection(); // auth cookie check runs at request time
  const authed = await isAdmin();
  return <AdminApp initialAuthed={authed} />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F3EE]" />}>
      <AdminPageContent />
    </Suspense>
  );
}
