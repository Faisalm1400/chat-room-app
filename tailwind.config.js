/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: "#070508",
        foreground: "#fafafa",
        card: "#140d12",
        "card-foreground": "#fafafa",
        popover: "#161015",
        "popover-foreground": "#fafafa",
        primary: "#E51937",
        "primary-foreground": "#ffffff",
        secondary: "#1f151b",
        "secondary-foreground": "#fafafa",
        muted: "#1a1116",
        "muted-foreground": "#a1a1aa",
        accent: "#26161e",
        "accent-foreground": "#fafafa",
        destructive: "#E51937",
        border: "rgba(255, 255, 255, 0.1)",
        input: "rgba(255, 255, 255, 0.12)",
        ring: "#E51937",
      },
    },
  },
  plugins: [],
};
