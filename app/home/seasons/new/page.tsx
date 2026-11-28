import { SeasonForm } from "@/components/season-form";
import { getI18n } from "@/lib/i18n/server";

export default async function NewSeasonPage() {
  const { t } = await getI18n();
  return (
    <>
      <h1 className="font-bold text-2xl">{t.season.newTitle}</h1>
      <SeasonForm />
    </>
  );
}
