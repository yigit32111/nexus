import { connection } from "next/server";
import ChatWorkspace from "./ChatWorkspace";

// The authenticated document must render with this request's CSP nonce.
// Anonymous visitors are rewritten to /welcome by the session middleware.
export default async function Home() {
  await connection();
  return <ChatWorkspace />;
}
