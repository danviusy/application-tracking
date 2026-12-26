import { Suspense } from "react";
import { SeasonForm } from "@/components/season-form";
import { LoadingText, PageTitle } from "@/components/i18n-text";

export default function NewSeasonPage() {
  return (
    <>
      <PageTitle page="newSeason" />
      {/* SeasonForm loads data, so it streams inside <Suspense> */}
      <Suspense fallback={<LoadingText />}>
        <SeasonForm />
      </Suspense>
    </>
  );
}
