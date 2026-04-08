import type { UILibrary } from "@hulla/ui"

export const config: UILibrary = {
  name: "@hulla/ui",
  url: "https://hulla.dev/docs/ui",
  author: "Samuel Hulla",
  frameworks: {
    react: "./react",
    "react-unstyled": "./react-unstyled",
  },
  targetFrameworks: {
    react: "react",
    "react-unstyled": "react",
  },
  targetThemes: {
    react: "styled",
    "react-unstyled": "unstyled",
  },
  version: "0.0.0",
  copyFiles: {
    react: [{ src: "lib/style.ts", dest: "lib/style.ts", required: true }],
    "react-unstyled": [{ src: "lib/style.ts", dest: "lib/style.ts", required: true }],
  },
}
