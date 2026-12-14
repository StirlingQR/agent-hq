import type { MetadataRoute } from "next";

/** Lets Chrome or Edge install the chat as its own app window ("Install Agent HQ" in the address bar). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/chat",
    name: "Agent HQ",
    short_name: "Agent HQ",
    description: "Chat with your team of AI agents.",
    start_url: "/chat",
    scope: "/",
    display: "standalone",
    background_color: "#1a1d21",
    theme_color: "#1a1d21",
    icons: [
      { src: "/agent-hq-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/agent-hq-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
