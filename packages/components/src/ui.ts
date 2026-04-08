import { createLibrary } from "@hulla/ui"

export const ui = createLibrary({
  name: "@hulla/ui",
  version: "0.0.0",
  author: "Samuel Hulla",
  url: "https://hulla.dev/docs/ui",
  tsconfigPath: "./tsconfig.json",
  outputRootDir: "../../generated",
  targets: {
    react: {
      framework: "react",
      theme: "styled",
      inputDir: "./src/react",
      outputDir: "./react",
      copyFiles: [{ src: "lib/style.ts", dest: "lib/style.ts" }],
      packageJson: {
        modifier: (pkg) => ({
          ...pkg,
          dependencies: {
            ...pkg.dependencies,
            "@hulla/style": "catalog:",
            react: "*",
            "react-dom": "*",
          },
          devDependencies: {
            ...pkg.devDependencies,
            "@types/react": "*",
            "@types/react-dom": "*",
          },
        }),
      },
    },
    "react-unstyled": {
      framework: "react",
      theme: "unstyled",
      inputDir: "./src/react",
      outputDir: "./react-unstyled",
      copyFiles: [{ src: "lib/style.ts", dest: "lib/style.ts" }],
      packageJson: {
        modifier: (pkg) => ({
          ...pkg,
          dependencies: {
            ...pkg.dependencies,
            "@hulla/style": "catalog:",
            react: "*",
            "react-dom": "*",
          },
          devDependencies: {
            ...pkg.devDependencies,
            "@types/react": "*",
            "@types/react-dom": "*",
          },
        }),
      },
    },
  },
  tsconfig: {},
  packageJson: {
    installDepCommand: "bun add",
    installDevDepCommand: "bun add -d",
    modifier: (pkg) => ({
      ...pkg,
      devDependencies: {
        ...pkg.devDependencies,
        typescript: "*",
      },
    }),
  },
  scripts: {
    postBuild: 'cd ../.. && bun run prettier --write "./generated/**/*.{ts,tsx,md,json,css}"',
  },
})
