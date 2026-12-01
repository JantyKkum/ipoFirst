import { getAllSerializedIpos } from "@/lib/ipo-service";
import { RadarClient } from "@/components/RadarClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ipos = await getAllSerializedIpos();
  return <RadarClient initialIpos={ipos} />;
}
