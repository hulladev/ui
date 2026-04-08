import { cn } from "@/lib/style"
import type { ButtonHTMLAttributes, DetailedHTMLProps, PropsWithChildren } from "react"
import type { ButtonVariant } from "./button.variant"

export type ButtonProps = PropsWithChildren<
  DetailedHTMLProps<ButtonHTMLAttributes<HTMLButtonElement>, HTMLButtonElement>
> & {
  variant: ButtonVariant
}

export function Button({ className, variant, ...props }: ButtonProps) {
  return <button {...props} className={cn(className)} data-variant={variant} />
}
