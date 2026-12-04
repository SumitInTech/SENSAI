import React from "react";
import { cn } from "@/lib/utils";

export type SensaiIconProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  variant?: "color" | "mono";
};

export function SensaiIcon({
  className,
  alt = "SENSAI",
  ...props
}: SensaiIconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/sensai-icon.png"
      alt={alt}
      className={cn("shrink-0 rounded-full object-cover", className)}
      {...props}
    />
  );
}

export function SensaiWordmark({
  className,
  alt = "SENSAI",
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/sensai-wordmark.png"
      alt={alt}
      className={cn(
        "h-6 w-auto shrink-0 object-contain rounded-md dark:bg-[#faf8f4] dark:px-1.5 dark:py-0.5",
        className
      )}
      {...props}
    />
  );
}

export function SensaiLogo({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)} {...props}>
      <SensaiIcon className="size-8" />
      <SensaiWordmark className="h-6" />
    </div>
  );
}
