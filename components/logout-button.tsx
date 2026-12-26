"use client";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";

export function LogoutButton() {
  const { t } = useI18n();
  const router = useRouter();

  const logout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  return <Button variant="destructive" className="colorless-border" onClick={logout}>{t.nav.logout}</Button>;
}
