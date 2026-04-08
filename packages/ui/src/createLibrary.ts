import { build } from "./build"
import { Config, UILibraryAPI } from "./types.public"

export function createLibrary<const C extends Config>(config: C): UILibraryAPI<C> {
  return {
    build: () => build(config),
    config,
  }
}
