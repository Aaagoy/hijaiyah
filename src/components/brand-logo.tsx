import Image from "next/image";
import logo from "./brand-logo.png";

/**
 * The app logo: an open book with an alif. It replaces the visible app name, so its alt text carries it.
 * Cropped from public/bacaiqra.png; app/icon.png, apple-icon.png and favicon.ico come from the same picture.
 */
export function BrandLogo({ size, className = "" }: { size: number; className?: string }) {
  // Always at the top of the page, so it should not wait for lazy loading.
  return <Image src={logo} alt="BacaIQRA" width={size} height={size} loading="eager" className={className} />;
}
