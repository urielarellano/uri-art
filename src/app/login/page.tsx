import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-sm px-6 py-24">
      <h1 className="mb-8 text-2xl">Log in</h1>
      <LoginForm />
    </main>
  );
}
