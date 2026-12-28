"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertCircle, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { DEFAULT_WORKSPACE_NAME, DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";

const getSafeCallbackUrl = (raw: string | null): string => {
  const fallback = `/w/${DEFAULT_WORKSPACE_SLUG}/timer`;
  if (!raw) return fallback;
  // Allow only same-origin relative paths (prevents open redirect attacks).
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return fallback;
}

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);
  const [isAutofillUnlocked, setIsAutofillUnlocked] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      const result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (!result || result.error) {
        setError("Invalid email or password, or your account is deactivated.");
        setIsPending(false);
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
      setIsPending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="flex flex-col items-center text-center">
        <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Clock className="size-5" />
        </div>
        <CardTitle className="text-lg font-semibold">
          Sign in to TimeTrack
        </CardTitle>
        <CardDescription>
          {DEFAULT_WORKSPACE_NAME} workspace · Use your email and password
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="signin-email"
              type="email"
              autoComplete="off"
              readOnly={!isAutofillUnlocked}
              onFocus={() => setIsAutofillUnlocked(true)}
              placeholder="name@andortech.test"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isPending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              name="signin-password"
              autoComplete="new-password"
              readOnly={!isAutofillUnlocked}
              onFocus={() => setIsAutofillUnlocked(true)}
              placeholder="Enter your password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isPending}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Signing in...
              </>
            ) : (
              "Sign in"
            )}
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            Need an account or password reset? Contact your Admin.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
