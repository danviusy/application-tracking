import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/logout-button";

export default async function HomePage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  
  const { data: applications } = await supabase
  .from("applications")
  .select("*")
  .order("application_deadline", { ascending: true });

  // Proxy already guards this route; this is a second line of defence.
  if (error || !data?.claims) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen flex flex-col items-center">
      <nav className="w-full flex justify-center border-b border-b-foreground/10 h-16">
        <div className="w-full max-w-5xl flex justify-between items-center p-3 px-5 text-sm">
          <span className="font-semibold">Application tracking</span>
          <div className="flex items-center gap-4">
            {data.claims.email}
            <LogoutButton />
          </div>
        </div>
      </nav>
      <div className="w-full max-w-5xl p-5">
        <h1 className="font-bold text-2xl">Home</h1>
      </div>
    </main>
  );
}
