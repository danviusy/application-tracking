import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/logout-button";
import { I18nProvider } from "@/lib/i18n/client";
import { getI18n } from "@/lib/i18n/server";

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

// Reads the signed-in user, so the whole shell renders inside <Suspense>.
// Everything under /home can call getI18n() / useI18n().
async function Shell({ children }: { children: React.ReactNode }) {
  const { locale, t } = await getI18n();

  return (
    <I18nProvider locale={locale}>
      {/* vine-background (app/globals.css): vine down the right side */}
      <main className="min-h-screen bg-white vine-background flex flex-col items-center">
        <nav className="w-full flex justify-center border-b border-b-foreground/10 h-16">
          <div className="w-full max-w-5xl flex justify-between items-center p-3 px-5 text-sm">
            <div className="flex items-center gap-4">
              <Link href="/home" className="font-semibold">
                {t.nav.appTitle}
              </Link>
              <Link href="/home/all-companies" className="underline">
                {t.nav.allCompanies}
              </Link>
              {/* <Link href="/home/applications/not-applied" className="underline">
                {t.nav.applications} 
              </Link> 
              <Link href="/home/companies" className="underline">
                {t.nav.companies}
              </Link>*/}
            </div>
            <div className="flex items-center gap-4">
              <Suspense>
                <UserInfo />
              </Suspense>
            </div>
          </div>
        </nav>
        <div className="w-full max-w-5xl p-5 flex flex-col gap-6">{children}</div>
      </main>
    </I18nProvider>
  );
}

// Shared nav for everything under /home
export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
