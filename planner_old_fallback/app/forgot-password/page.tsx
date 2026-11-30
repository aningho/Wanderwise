import type { Metadata } from "next";

import { ForgotPasswordClient } from "@/components/auth/ForgotPasswordClient";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Reset password — ${APP_NAME}`,
};

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <ForgotPasswordClient />
    </main>
  );
}
