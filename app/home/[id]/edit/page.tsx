import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ApplicationForm } from "@/components/application-form";
import type { Application } from "@/lib/types";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: application } = await supabase
    .from("applications")
    .select("*")
    .eq("id", id)
    .maybeSingle<Application>();

  // Not found, invalid id, or someone else's row (RLS hides it) → 404
  if (!application) notFound();

  return <ApplicationForm application={application} />;
}

export default function EditApplicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <>
      <h1 className="font-bold text-2xl">Edit application</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <EditContent params={params} />
      </Suspense>
    </>
  );
}
