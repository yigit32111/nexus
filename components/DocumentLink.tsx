import type {ComponentPropsWithoutRef} from "react";

type Props = Omit<ComponentPropsWithoutRef<"a">, "href"> & {
  href: "/" | "/welcome" | "/login" | "/plans" | "/help";
};

// Returning to the workspace must request a fresh document and CSP nonce.
export function DocumentLink({href, ...props}: Props) {
  return <a href={href} {...props} />;
}
