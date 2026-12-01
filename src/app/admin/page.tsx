import { getAllSerializedIpos } from "@/lib/ipo-service";
import { AdminStudioClient } from "@/components/AdminStudioClient";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; ipo?: string }>;
}) {
  const { tab, ipo } = await searchParams;
  const ipos = await getAllSerializedIpos();
  const validTabs = ["opinion", "sync", "pdf", "manage", "settings"] as const;
  const initialTab = validTabs.includes(tab as (typeof validTabs)[number])
    ? (tab as (typeof validTabs)[number])
    : "opinion";

  return (
    <AdminStudioClient
      initialIpos={ipos}
      initialTab={initialTab}
      initialIpoSlug={ipo}
    />
  );
}
