import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { requireMembership } from "@/server/auth";

export default async function SignInPage() {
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
    </main>
  );
}
