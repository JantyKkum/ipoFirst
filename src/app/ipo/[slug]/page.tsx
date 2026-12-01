import { notFound } from "next/navigation";
import { getAllSerializedIpos, getSerializedIpo } from "@/lib/ipo-service";
import { IpoWorkspaceClient } from "@/components/IpoWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function IpoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const { tab } = await searchParams;
  const [ipo, allIpos] = await Promise.all([
    getSerializedIpo(slug),
    getAllSerializedIpos(),
  ]);

  if (!ipo) notFound();

  const validTabs = ["overview", "public", "ai", "quickread"] as const;
  const initialTab = validTabs.includes(tab as (typeof validTabs)[number])
    ? (tab as (typeof validTabs)[number])
    : "overview";

  return (
    <IpoWorkspaceClient
      initialIpo={ipo}
      allIpos={allIpos.map((i) => ({
        slug: i.slug,
        name: i.name,
        code: i.code,
        status: i.status,
      }))}
      initialTab={initialTab}
    />
  );
}
