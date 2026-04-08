export const buttonVariants = ["primary", "outlined"] as const

export type ButtonVariant = (typeof buttonVariants)[number]
