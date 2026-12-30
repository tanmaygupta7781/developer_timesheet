import { redirect } from "next/navigation";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { requireMembership } from "@/server/auth";

export default async function HomePage() {
  let isActiveMember = false;
  try {
    await requireMembership(DEFAULT_WORKSPACE_SLUG);
    isActiveMember = true;
  } catch {
    isActiveMember = false;
  }

  if (isActiveMember) {
    redirect(`/w/${DEFAULT_WORKSPACE_SLUG}/timer`);
  }
  redirect("/sign-in");
}
