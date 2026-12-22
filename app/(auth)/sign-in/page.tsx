import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { auth } from "@/server/auth";

export default async function SignInPage() {
  const session = await auth();
  if (session?.user?.id) {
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
