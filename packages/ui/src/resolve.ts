type ResolvedRecordValue<T> = T extends Record<string, infer TValue> ? TValue : never

export type ResolvedValue<T> = T extends { framework: infer TFramework }
  ? ResolvedValue<ResolvedRecordValue<TFramework>> | undefined
  : T extends { theme: infer TTheme }
    ? ResolvedValue<ResolvedRecordValue<TTheme>> | undefined
    : T

export function resolve<const T>(value: T): ResolvedValue<T> {
  throw new Error(
    `[🤖 @hulla/ui]: Do not use resolve in your components directly. It should be used in template you run build on`
  )
}
