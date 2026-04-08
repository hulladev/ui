import { vn } from "@/lib/style"
import type { HullaContextValue } from "@hulla/ui"

export const buttonCss = {
  theme: {
    styled: vn({
      primary: "bg-blue-500",
      outlined: "bg-transparent border border-gray-300",
    }),
    unstyled: undefined,
  },
} satisfies HullaContextValue<ReturnType<typeof vn>>

export const className = {
  theme: {
    styled: "p-2 border-4 border-red-500 rounded",
    unstyled: undefined,
  },
} satisfies HullaContextValue<string>
