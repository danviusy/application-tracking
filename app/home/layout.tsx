import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/logout-button";

// Reads the session cookie, so it renders inside <Suspense> (cacheComponents is on).
async function UserInfo() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;

  return (
    <div className="flex items-center gap-4">
      {data.claims.email}
      <LogoutButton />
    </div>
  );
}

// Shared nav for /home, /home/new and /home/[id]/edit
export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex flex-col items-center">
      <nav className="w-full flex justify-center border-b border-b-foreground/10 h-16">
        <div className="w-full max-w-5xl flex justify-between items-center p-3 px-5 text-sm">
          <Link href="/home" className="font-semibold">
            Application tracking
          </Link>
          <Suspense>
            <UserInfo />
          </Suspense>
        </div>
      </nav>
      <div className="w-full max-w-5xl p-5 flex flex-col gap-6">{children}</div>
    </main>
  );
}
