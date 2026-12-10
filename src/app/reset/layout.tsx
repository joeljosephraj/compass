import type { Metadata } from "next";

// The tab title stays "Reset" at all times on this page, locked or not.
export const metadata: Metadata = {
  title: { absolute: "Reset" },
};

export default function ResetLayout({ children }: { children: React.ReactNode }) {
  return children;
}
