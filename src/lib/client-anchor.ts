export function clientAnchor(email: string) {
  return `client-${email.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}`;
}
