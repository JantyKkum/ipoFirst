import { redirect } from "next/navigation";
import { getAllSerializedIpos } from "@/lib/ipo-service";

export const dynamic = "force-dynamic";

export default async function IpoIndexRedirectPage() {
  const ipos = await getAllSerializedIpos();
  if (ipos.length > 0) {
    redirect(`/ipo/${ipos[0].slug}`);
  }
  redirect("/");
}
