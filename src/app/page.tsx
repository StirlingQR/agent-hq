import { redirect } from "next/navigation";

/** The chat is the whole app. */
export default function Home() {
  redirect("/chat");
}
