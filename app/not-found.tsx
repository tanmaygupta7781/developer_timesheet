import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function GlobalNotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Page not found</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            The page you are looking for does not exist or you do not have access to it.
          </p>
          <Link href="/">
            <Button size="sm">Go to Workspace</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

