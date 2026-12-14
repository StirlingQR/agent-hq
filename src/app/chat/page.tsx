import type { Metadata } from "next";
import { ChatApp } from "@/components/chat/ChatApp";

export const metadata: Metadata = {
  title: "Agent HQ",
  description: "Chat with your team of AI agents.",
  icons: { icon: "/agent-hq-icon.svg", apple: "/agent-hq-192.png" },
};

export default function ChatPage() {
  return <ChatApp />;
}
