import { redirect } from "next/navigation";

/** The home page editor now lives at /admin; this keeps old links working. */
export default function OldAdminHomePage() {
  redirect("/admin");
}
