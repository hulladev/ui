import { className as base, buttonCss } from "@/+css/button.css"
import { cn } from "@/lib/style"
import { resolve } from "@hulla/ui"
import type { ButtonHTMLAttributes, DetailedHTMLProps, PropsWithChildren } from "react"
import type { ButtonVariant } from "./button.variant.react"

const $variant = resolve(buttonCss)

export type ButtonProps = PropsWithChildren<
  DetailedHTMLProps<ButtonHTMLAttributes<HTMLButtonElement>, HTMLButtonElement>
> & {
  variant: ButtonVariant
}

export function Button({ className, variant, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={cn(resolve(base), $variant?.(variant), className)}
      data-variant={variant}
    />
  )
}
