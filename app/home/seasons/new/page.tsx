import { Suspense } from "react";
import { SeasonForm } from "@/components/season-form";
import { LoadingText, PageTitle } from "@/components/i18n-text";

export default function NewSeasonPage() {
  return (
    <>
      <PageTitle page="newSeason" />
      {/* SeasonForm reads the language cookie, so it streams inside <Suspense> */}
      <Suspense fallback={<LoadingText />}>
        <SeasonForm />
      </Suspense>
    </>
  );
}
