import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs:ClassValue[]) { return twMerge(clsx(inputs)); }

export function Card({className,...props}:React.ComponentProps<"section">) {
  return <section data-slot="card" className={cn("card",className)} {...props}/>;
}

const buttonVariants=cva("",{
  variants:{variant:{primary:"primary",secondary:"secondary",quiet:"quiet"}},
  defaultVariants:{variant:"secondary"},
});

// Composant Shadcn Button adapté aux variantes et aux styles du tableau de bord.
export function Button({className,variant,type="button",asChild=false,...props}:
  React.ComponentProps<"button">&VariantProps<typeof buttonVariants>&{asChild?:boolean}) {
  const Component=asChild?Slot:"button";
  return <Component data-slot="button" type={asChild?undefined:type} className={cn(buttonVariants({variant}),className)} {...props}/>;
}
