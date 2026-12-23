// Keep the HTTP response and static-host build in sync. The meta policy cannot
// enforce frame-ancestors; only the HTTP header can do so.
const directives = [
  "default-src 'self'",
  "script-src 'self'",
  "script-src-attr 'none'",
  "style-src 'self'",
  "style-src-attr 'none'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'"
];
export const META_POLICY = directives.join('; ');
export const HTTP_POLICY = META_POLICY + "; frame-ancestors 'none'";
