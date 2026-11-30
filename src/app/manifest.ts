import type { MetadataRoute } from "next";

// Lets the ASHA add the app to her home screen from Chrome on Android.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ASHA Awaaz",
    short_name: "ASHA Awaaz",
    description: "Speak the visit, the form fills itself.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8faf9",
    theme_color: "#0f766e",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
