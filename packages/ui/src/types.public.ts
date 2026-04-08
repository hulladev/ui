import type { PackageJson, TsConfigJson } from "type-fest"

export type Frameworks = readonly string[]
export type Targets = Record<string, UITargetDefinition<string>>
export type HullaFramework = "react" | "solid" | "svelte" | "astro"
export type HullaTheme = "styled" | "unstyled"
export type HullaThemeValue<T, Theme extends string = HullaTheme> = {
  theme: { [K in Theme]: T | undefined }
}
export type HullaFrameworkValue<
  T,
  Framework extends string = HullaFramework,
  Theme extends string = HullaTheme,
> = {
  framework: Partial<Record<Framework, T | HullaThemeValue<T, Theme> | undefined>>
}
export type HullaContextValue<
  T,
  Framework extends string = HullaFramework,
  Theme extends string = HullaTheme,
> = HullaThemeValue<T, Theme> | HullaFrameworkValue<T, Framework, Theme>

// Entry can be simple string or object with metadata
export type CopyFileEntry =
  | string
  | {
      src: string
      dest?: string // Defaults to src path
      required?: boolean // Defaults to true
      description?: string // For CLI display
    }

// Always normalized in output
export type NormalizedCopyFile = {
  src: string
  dest: string
  required: boolean
  description?: string
}

export type OutputDirs<F extends Frameworks> = {
  rootDir: string
  frameworks: Record<F[number], string>
}

export type PackageJsonConfig<K extends string = string> = {
  installDepCommand: string
  installDevDepCommand: string
  modifier?: (packageJson: PackageJson) => PackageJson
  frameworkModifiers?: Partial<Record<K, (packageJson: PackageJson) => PackageJson>>
}

export type TsconfigConfig<K extends string = string> = {
  modifier?: (config: TsConfigJson) => TsConfigJson
  frameworkModifiers?: Partial<Record<K, (config: TsConfigJson) => TsConfigJson>>
}

export type UIScriptsConfig = {
  preBuild?: string
  postBuild?: string
}

export type UIBaseConfig = {
  name: string
  url?: string
  version: string
  author?: string | string[]
  basePath?: string
  tsconfigPath?: string
  packageJson: PackageJsonConfig
  scripts: UIScriptsConfig
}

export type SingleTargetConfig<F extends Frameworks> = UIBaseConfig & {
  frameworks: F
  inputDirs: Record<F[number], string[] | string>
  outputDirs: OutputDirs<F>
  copyFiles?: Partial<Record<F[number], CopyFileEntry[]>> & { shared?: CopyFileEntry[] }
  tsconfig?: TsconfigConfig<F[number]>
}

export type UITargetDefinition<F extends string> = {
  framework: F
  theme?: string
  inputDir: string[] | string
  outputDir: string
  copyFiles?: CopyFileEntry[]
  packageJson?: {
    modifier?: (packageJson: PackageJson) => PackageJson
  }
  tsconfig?: {
    modifier?: (config: TsConfigJson) => TsConfigJson
  }
}

export type MultiTargetConfig<T extends Targets> = UIBaseConfig & {
  outputRootDir: string
  targets: T
  copyFiles?: CopyFileEntry[]
  tsconfig?: TsconfigConfig
}

export type Config<F extends Frameworks = Frameworks, T extends Targets = Targets> =
  | SingleTargetConfig<F>
  | MultiTargetConfig<T>

export type UILibraryAPI<C extends Config = Config> = {
  config: C
  build: () => Promise<void>
}

export type UILibrary = {
  name: string
  url?: string
  author?: string | string[]
  frameworks: Record<string, string>
  version: string
  targetFrameworks?: Record<string, string>
  targetThemes?: Record<string, string | undefined>
  copyFiles?: {
    shared?: NormalizedCopyFile[]
  } & Record<string, NormalizedCopyFile[]>
}
