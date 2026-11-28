import { redirect } from "next/navigation";

// The proxy sends signed-out users to /login before this runs.
export default function RootPage() {
  redirect("/home");
}
