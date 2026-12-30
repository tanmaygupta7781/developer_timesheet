import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function WorkspaceNotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Workspace not available
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            You do not have active access to this workspace, or it does not exist.
          </p>
          <div className="flex justify-center gap-2">
            <Link href="/sign-in">
              <Button size="sm">Sign in</Button>
            </Link>
            <Link href="/">
              <Button variant="outline" size="sm">
                Go to Default Workspace
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
