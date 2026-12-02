import type { Metadata } from "next";

// The page is a client component, so its tab title is set here.
export const metadata: Metadata = { title: "Masuk" };

export default function Layout({ children }: LayoutProps<"/masuk">) {
  return children;
}
