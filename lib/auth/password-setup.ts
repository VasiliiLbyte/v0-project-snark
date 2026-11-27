import { createHash, randomBytes } from "node:crypto"

export function generateTemporaryPassword(): string {
  return randomBytes(18).toString("base64url")
}

export function passwordSetupCredential(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("base64url")
}
