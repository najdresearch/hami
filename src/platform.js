import { createHmac } from "node:crypto";
export { randomBytes } from "node:crypto";
export { isIP } from "node:net";
export const mac = (secret, value) =>
  createHmac("sha256", secret).update(value).digest();
export const hex = (bytes) => bytes.toString("hex");
export const firstWord = (bytes) => bytes.readUInt32BE();
