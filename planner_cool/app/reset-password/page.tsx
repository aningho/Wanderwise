import type { Metadata } from "next";

import { ResetPasswordClient } from "@/components/auth/ResetPasswordClient";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Choose a new password — ${APP_NAME}`,
};

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <ResetPasswordClient />
    </main>
  );
}
