import { Suspense } from "react";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { LanguageSwitch } from "@/components/language-switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { I18nProvider } from "@/lib/i18n/client";
import { getI18n } from "@/lib/i18n/server";

// Reads the language cookie, so it renders inside <Suspense>.
async function LoginContent() {
  const { locale, t } = await getI18n();

  return (
    <I18nProvider locale={locale}>
      <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm flex flex-col gap-3">
          <div className="self-end">
            <LanguageSwitch />
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">{t.login.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <GoogleSignInButton />
            </CardContent>
          </Card>
        </div>
      </div>
    </I18nProvider>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
