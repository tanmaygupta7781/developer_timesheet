import { redirect } from "next/navigation";
import { SwaggerViewer } from "@/components/api-docs/swagger-viewer";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { requireMembership } from "@/server/auth";
import { AppError } from "@/server/shared/errors";

export default async function ApiDocsPage() {
  try {
    await requireMembership(DEFAULT_WORKSPACE_SLUG);
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.code === "UNAUTHENTICATED" || error.code === "FORBIDDEN")
    ) {
      redirect(`/sign-in?callbackUrl=${encodeURIComponent("/api-docs")}`);
    }
    throw error;
  }

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b px-5 py-4">
        <h1 className="text-xl font-semibold">Developer Timesheet API</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign in to the app before using Try it out. Requests use your current session.
        </p>
      </header>
      <SwaggerViewer />
    </main>
  );
}
