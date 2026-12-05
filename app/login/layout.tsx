import type {ReactNode} from "react";
// The request nonce must be present on each rendered document.
export const dynamic="force-dynamic";
export default function AuthDocumentLayout({children}:{children:ReactNode}){return children;}
