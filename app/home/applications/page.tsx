import { redirect } from "next/navigation";

// /home/applications → the first list
export default function ApplicationsIndex() {
  redirect("/home/applications/not-applied");
}
