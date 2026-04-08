import { constants, Dirent } from "node:fs"
import { access, copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { cwd } from "node:process"
import type { PackageJson, TsConfigJson } from "type-fest"
import { BuildCache } from "./buildCache"
import { execAsync } from "./helpers/execAsync"
import { generateComponent, getGeneratedOutputFilename } from "./helpers/generateComponent"
import { generateFrameworkPackageJson } from "./helpers/generateFrameworkPackageJson"
import { generateFrameworkTsconfig } from "./helpers/generateFrameworkTsconfig"
import { dimPath, formatFramework, formatPath, log } from "./helpers/log"
import {
  Config,
  CopyFileEntry,
  Frameworks,
  MultiTargetConfig,
  NormalizedCopyFile,
  SingleTargetConfig,
  Targets,
} from "./types.public"
import { entries, validateFrameworkPath } from "./utils/objects"

type NormalizedTarget = {
  name: string
  framework: string
  theme?: string
  inputDirs: string[]
  outputDir: string
  copyFiles: NormalizedCopyFile[]
  packageJsonModifier?: (packageJson: PackageJson) => PackageJson
  tsconfigModifier?: (config: TsConfigJson) => TsConfigJson
}

type NormalizedConfig = {
  name: string
  url?: string
  version: string
  author?: string | string[]
  basePath?: string
  tsconfigPath?: string
  outputRootDir: string
  packageJson: MultiTargetConfig<Targets>["packageJson"]
  scripts: MultiTargetConfig<Targets>["scripts"]
  tsconfig?: MultiTargetConfig<Targets>["tsconfig"]
  targets: NormalizedTarget[]
}

async function findWorkspaceRoot(startPath: string): Promise<string> {
  let current = startPath
  const maxDepth = 10
  for (let i = 0; i < maxDepth; i++) {
    const packageJsonPath = join(current, "package.json")
    try {
      const content = await readFile(packageJsonPath, "utf-8")
      const pkg = JSON.parse(content)
      if (pkg.workspaces) {
        return current
      }
    } catch {
      // Continue searching up
    }
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return startPath
}

function normalizeCopyFileEntry(entry: CopyFileEntry): NormalizedCopyFile {
  if (typeof entry === "string") {
    return { src: entry, dest: entry, required: true }
  }
  return {
    src: entry.src,
    dest: entry.dest ?? entry.src,
    required: entry.required ?? true,
    ...(entry.description && { description: entry.description }),
  }
}

function normalizeRelPath(path: string): string {
  return path.split(sep).join("/")
}

function formatObjectKey(key: string): string {
  return /^[$A-Z_][0-9A-Z_$]*$/i.test(key) ? key : `'${key}'`
}

function isMultiTargetConfig(config: Config): config is MultiTargetConfig<Targets> {
  return "targets" in config
}

function toInputDirs(inputDir: string[] | string | undefined, targetName: string): string[] {
  if (!inputDir) {
    throw new Error(`Missing inputDir for target '${targetName}'`)
  }

  return Array.isArray(inputDir) ? inputDir : [inputDir]
}

function normalizeConfig(config: Config): NormalizedConfig {
  if (isMultiTargetConfig(config)) {
    return {
      name: config.name,
      url: config.url,
      version: config.version,
      author: config.author,
      basePath: config.basePath,
      tsconfigPath: config.tsconfigPath,
      outputRootDir: config.outputRootDir,
      packageJson: config.packageJson,
      scripts: config.scripts,
      tsconfig: config.tsconfig,
      targets: entries(config.targets).map(([targetName, target]) => ({
        name: String(targetName),
        framework: target.framework,
        theme: target.theme,
        inputDirs: toInputDirs(target.inputDir, String(targetName)),
        outputDir: target.outputDir,
        copyFiles: [...(config.copyFiles ?? []), ...(target.copyFiles ?? [])].map(
          normalizeCopyFileEntry
        ),
        packageJsonModifier: target.packageJson?.modifier,
        tsconfigModifier: target.tsconfig?.modifier,
      })),
    }
  }

  const singleConfig = config as SingleTargetConfig<Frameworks>
  return {
    name: singleConfig.name,
    url: singleConfig.url,
    version: singleConfig.version,
    author: singleConfig.author,
    basePath: singleConfig.basePath,
    tsconfigPath: singleConfig.tsconfigPath,
    outputRootDir: singleConfig.outputDirs.rootDir,
    packageJson: singleConfig.packageJson,
    scripts: singleConfig.scripts,
    tsconfig: singleConfig.tsconfig,
    targets: entries(singleConfig.outputDirs.frameworks).map(([frameworkName, outputDir]) => {
      const targetName = String(frameworkName)
      return {
        name: targetName,
        framework: targetName,
        theme: undefined,
        inputDirs: toInputDirs(singleConfig.inputDirs[frameworkName], targetName),
        outputDir,
        copyFiles: [
          ...(singleConfig.copyFiles?.shared ?? []),
          ...(singleConfig.copyFiles?.[frameworkName] ?? []),
        ].map(normalizeCopyFileEntry),
        packageJsonModifier: singleConfig.packageJson.frameworkModifiers?.[frameworkName],
        tsconfigModifier: singleConfig.tsconfig?.frameworkModifiers?.[frameworkName],
      }
    }),
  }
}

async function collectExpectedOutputFiles(
  sourceRoot: string,
  framework: string
): Promise<Set<string>> {
  const expected = new Set<string>()

  async function walk(currentPath: string): Promise<void> {
    const dirEntries = await readdir(currentPath, { withFileTypes: true })

    await Promise.all(
      dirEntries.map(async (entry) => {
        const entryPath = join(currentPath, entry.name)
        if (entry.isDirectory()) {
          await walk(entryPath)
          return
        }

        const rel = relative(sourceRoot, entryPath)
        const relDir = dirname(rel)
        const outputName = getGeneratedOutputFilename(entry.name, framework)
        const outputRel = relDir === "." ? outputName : join(relDir, outputName)
        expected.add(normalizeRelPath(outputRel))
      })
    )
  }

  await walk(sourceRoot)
  return expected
}

async function pruneStaleOutputFiles(
  outputRoot: string,
  expectedFiles: Set<string>
): Promise<void> {
  async function walk(currentPath: string): Promise<void> {
    const dirEntries = await readdir(currentPath, { withFileTypes: true })

    await Promise.all(
      dirEntries.map(async (entry) => {
        const entryPath = join(currentPath, entry.name)
        if (entry.isDirectory()) {
          await walk(entryPath)
          const remaining = await readdir(entryPath)
          if (remaining.length === 0) {
            await rm(entryPath, { recursive: false, force: true })
          }
          return
        }

        const rel = normalizeRelPath(relative(outputRoot, entryPath))
        if (!expectedFiles.has(rel)) {
          await rm(entryPath, { force: true })
        }
      })
    )
  }

  await walk(outputRoot)
}

export async function build(config: Config, options: { force?: boolean } = {}): Promise<void> {
  log.section("🏗️ Build")

  const normalizedConfig = normalizeConfig(config)
  const basepath = normalizedConfig.basePath ?? cwd()
  const workspaceRoot = await findWorkspaceRoot(basepath)
  const cache = new BuildCache(basepath)
  log.item(`workspace: ${dimPath(basepath)}`)
  if (workspaceRoot !== basepath) {
    log.item(`root workspace: ${dimPath(workspaceRoot)}`)
  }

  if (options.force) {
    log.item("cache: force rebuild enabled")
    cache.clear()
  } else {
    await cache.load()
  }

  log.section("🧭 Validate")
  log.item("checking target output paths")
  log.item(
    `targets: ${normalizedConfig.targets
      .map((target) => `${formatFramework(target.name)} (${target.framework})`)
      .join(", ")}`
  )
  for (const target of normalizedConfig.targets) {
    if (!target.outputDir.startsWith("./")) {
      throw new Error(
        `Target output path for '${target.name}' must be relative (start with './'). Got: '${target.outputDir}'`
      )
    }

    validateFrameworkPath(basepath, normalizedConfig.outputRootDir, target.name, target.outputDir)
  }

  let componentsSkipped = 0
  let componentsRebuilt = 0

  if (normalizedConfig.scripts.preBuild) {
    log.section("🧪 Scripts")
    log.item("running pre-build script")
    await execAsync(normalizedConfig.scripts.preBuild)
  }

  const targetComponentDirs = await Promise.all(
    normalizedConfig.targets.map(async (target) => {
      const dirsWithPackageJson = await Promise.all(
        target.inputDirs.map(async (inputDir) => {
          const fullPath = join(basepath, inputDir)
          const dirEntries = await readdir(fullPath, { withFileTypes: true })

          const dirChecks = await Promise.all(
            dirEntries
              .filter((entry) => entry.isDirectory())
              .map(async (entry) => {
                const packageJsonPath = join(fullPath, entry.name, "package.json")
                try {
                  await access(packageJsonPath, constants.F_OK)
                  return { name: entry.name, path: join(fullPath, entry.name), target }
                } catch {
                  return null
                }
              })
          )

          return dirChecks.filter(
            (dir): dir is { name: string; path: string; target: NormalizedTarget } => dir !== null
          )
        })
      )

      return dirsWithPackageJson.flat()
    })
  ).then((dirs) => dirs.flat())

  await Promise.all(
    targetComponentDirs.map(async (component) => {
      const { name, path, target } = component

      const files = await readdir(path, { withFileTypes: true })
      const outputDir = join(normalizedConfig.outputRootDir, target.outputDir)
      const outputPath = join(basepath, outputDir, name)

      const sourceFiles: string[] = []
      async function collectFiles(dirPath: string, dirent: Dirent): Promise<void> {
        if (dirent.isDirectory()) {
          const subDirPath = join(dirPath, dirent.name)
          const subFiles = await readdir(subDirPath, { withFileTypes: true })
          await Promise.all(subFiles.map((f) => collectFiles(subDirPath, f)))
        } else {
          sourceFiles.push(join(dirPath, dirent.name))
        }
      }

      await Promise.all(files.map((file) => collectFiles(path, file)))

      const hasChanged = await cache.hasAnyFileChanged(sourceFiles)

      if (!hasChanged) {
        componentsSkipped++
        return
      }

      componentsRebuilt++
      log.item(`${formatFramework(target.name)} rebuilt component ${name}`)
      log.dimItem(dimPath(`${path} -> ${outputPath}`))
      await mkdir(outputPath, { recursive: true })

      await Promise.all(
        files.map((file) =>
          generateComponent({
            dirent: file,
            framework: target.framework,
            theme: target.theme,
            outputPath,
            tsconfigPath: normalizedConfig.tsconfigPath,
            cache,
          })
        )
      )

      const expectedOutputFiles = await collectExpectedOutputFiles(path, target.framework)
      await pruneStaleOutputFiles(outputPath, expectedOutputFiles)
    })
  )

  const outputTargets = normalizedConfig.targets.map((target) => ({
    ...target,
    outputPath: join(basepath, normalizedConfig.outputRootDir, target.outputDir),
  }))

  await Promise.all(outputTargets.map((target) => mkdir(target.outputPath, { recursive: true })))

  let loggedCopySection = false
  for (const target of outputTargets) {
    if (target.copyFiles.length === 0) continue

    const firstInputPath = target.inputDirs[0]
    if (!firstInputPath) continue
    const sourceDir = join(basepath, firstInputPath, "..")

    for (const file of target.copyFiles) {
      const sourcePath = join(sourceDir, file.src)
      const destPath = join(target.outputPath, file.dest)
      const destDir = dirname(destPath)

      await mkdir(destDir, { recursive: true })

      try {
        const hasChanged = await cache.hasFileChanged(sourcePath)
        let destinationExists = true
        try {
          await access(destPath, constants.F_OK)
        } catch {
          destinationExists = false
        }

        if (hasChanged || !destinationExists) {
          if (!loggedCopySection) {
            log.section("📄 Copy Files")
            loggedCopySection = true
          }
          await copyFile(sourcePath, destPath)
          await cache.markFileProcessed(sourcePath)
          log.item(`${formatFramework(target.name)} copied ${file.src}`)
          log.dimItem(dimPath(`${sourcePath} -> ${destPath}`))
        }
      } catch (error) {
        log.error(
          `failed copy for ${formatFramework(target.name)} (${formatPath(file.src)})`,
          error
        )
      }
    }
  }

  log.section("📦 Package.json")
  const frameworkInstallPlans: Array<{
    framework: string
    outputPath: string
    depCommand?: string
    devDepCommand?: string
  }> = []
  for (const target of outputTargets) {
    const packageJsonModifier = normalizedConfig.packageJson.modifier
    const targetPackageJsonModifier = target.packageJsonModifier

    const plan = await generateFrameworkPackageJson({
      framework: target.name,
      outputPath: target.outputPath,
      packageJson: {
        installDepCommand: normalizedConfig.packageJson.installDepCommand,
        installDevDepCommand: normalizedConfig.packageJson.installDevDepCommand,
        modifier: (pkg) => {
          let nextPkg = packageJsonModifier ? packageJsonModifier(pkg) : pkg
          if (targetPackageJsonModifier) {
            nextPkg = targetPackageJsonModifier(nextPkg)
          }
          return nextPkg
        },
      },
      cache,
      executeInstall: false,
    })
    frameworkInstallPlans.push({
      framework: target.name,
      outputPath: target.outputPath,
      depCommand: plan.depCommand,
      devDepCommand: plan.devDepCommand,
    })
  }

  if (frameworkInstallPlans.length > 0) {
    log.section("📥 Install")
    log.item("running bun install at root")
    await execAsync("bun install", { cwd: workspaceRoot })
  }

  log.section("⚙️ Tsconfig")
  for (const target of outputTargets) {
    const firstInputPath = target.inputDirs[0]
    if (!firstInputPath) continue
    const sourceTsconfigPath = join(basepath, firstInputPath, "tsconfig.json")
    const userTsconfigAbsolute = resolve(
      basepath,
      normalizedConfig.tsconfigPath ?? "./tsconfig.json"
    )

    try {
      await access(sourceTsconfigPath, constants.F_OK)

      await generateFrameworkTsconfig({
        framework: target.name,
        sourceTsconfigPath,
        outputPath: target.outputPath,
        userTsconfigPath: userTsconfigAbsolute,
        globalModifier: normalizedConfig.tsconfig?.modifier,
        frameworkModifier: target.tsconfigModifier,
      })
    } catch {
      log.warn(
        `${formatFramework(target.name)} skipped tsconfig generation (missing source tsconfig)`
      )
      log.dimItem(dimPath(sourceTsconfigPath))
    }
  }

  log.section("📝 Config")
  log.item("generating ui.config.ts")
  const uiConfigPath = join(basepath, normalizedConfig.outputRootDir, "ui.config.ts")
  const authorString = Array.isArray(normalizedConfig.author)
    ? `[${normalizedConfig.author.map((a) => `'${a}'`).join(", ")}]`
    : `'${normalizedConfig.author}'`

  const frameworksEntries = normalizedConfig.targets
    .map((target) => `  ${formatObjectKey(target.name)}: '${target.outputDir}'`)
    .join(",\n")
  const targetFrameworkEntries = normalizedConfig.targets
    .map((target) => `  ${formatObjectKey(target.name)}: '${target.framework}'`)
    .join(",\n")
  const targetThemeEntries = normalizedConfig.targets
    .map(
      (target) =>
        `  ${formatObjectKey(target.name)}: ${target.theme ? `'${target.theme}'` : "undefined"}`
    )
    .join(",\n")

  let copyFilesOutput = ""
  const normalizedCopyFiles: Record<string, NormalizedCopyFile[]> = {}
  for (const target of normalizedConfig.targets) {
    if (target.copyFiles.length > 0) {
      normalizedCopyFiles[target.name] = target.copyFiles
    }
  }

  if (Object.keys(normalizedCopyFiles).length > 0) {
    const formatFile = (file: NormalizedCopyFile) => {
      const parts = [`src: '${file.src}'`, `dest: '${file.dest}'`, `required: ${file.required}`]
      if (file.description) {
        parts.push(`description: '${file.description}'`)
      }
      return `{ ${parts.join(", ")} }`
    }

    const copyFilesEntries = Object.entries(normalizedCopyFiles)
      .map(
        ([key, files]) =>
          `    ${formatObjectKey(key)}: [\n      ${files.map(formatFile).join(",\n      ")}\n    ]`
      )
      .join(",\n")

    copyFilesOutput = `,\n  copyFiles: {\n${copyFilesEntries}\n  }`
  }

  const configLines = [
    `  name: '${normalizedConfig.name}',`,
    ...(normalizedConfig.url ? [`  url: '${normalizedConfig.url}',`] : []),
    ...(normalizedConfig.author ? [`  author: ${authorString},`] : []),
    `  frameworks: {`,
    frameworksEntries,
    `  },`,
    `  targetFrameworks: {`,
    targetFrameworkEntries,
    `  },`,
    `  targetThemes: {`,
    targetThemeEntries,
    `  },`,
    `  version: '${normalizedConfig.version}'${copyFilesOutput}`,
  ]

  const uiConfigContent = `import type { UILibrary } from '@hulla/ui'

export const config: UILibrary = {
${configLines.join("\n")}
}
`

  await mkdir(dirname(uiConfigPath), { recursive: true })
  await writeFile(uiConfigPath, uiConfigContent, "utf-8")
  log.item(`wrote ui.config.ts: ${dimPath(uiConfigPath)}`)

  if (normalizedConfig.scripts.postBuild) {
    log.section("🧪 Scripts")
    log.item("running post-build script")
    await execAsync(normalizedConfig.scripts.postBuild)
  }

  await cache.save()

  log.section("📊 Metrics")
  log.item(`components rebuilt: ${componentsRebuilt}`)
  log.item(`components skipped (cache): ${componentsSkipped}`)
  if (componentsSkipped > 0) {
    const percentSkipped = Math.round(
      (componentsSkipped / (componentsRebuilt + componentsSkipped)) * 100
    )
    log.item(`cache hit rate: ${percentSkipped}%`)
  }
}
