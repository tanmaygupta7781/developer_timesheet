import { redirect } from "next/navigation";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { auth } from "@/server/auth";

export default async function HomePage() {
  const session = await auth();
  if (session?.user?.id) {
    redirect(`/w/${DEFAULT_WORKSPACE_SLUG}/timer`);
  }
  redirect("/sign-in");
}
