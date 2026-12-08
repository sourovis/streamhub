export class EmbedUrlValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbedUrlValidationError";
  }
}

export function parseAllowedEmbedHosts(value: string | undefined) {
  return new Set(
    (value ?? "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function validateEmbedUrl(value: string, allowedHosts: ReadonlySet<string>) {
  const urlValue = value.trim();
  if (!urlValue || urlValue.length > 2048) {
    throw new EmbedUrlValidationError("Embed URL is required and must be 2048 characters or fewer.");
  }

  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    throw new EmbedUrlValidationError("Enter a valid absolute HTTPS embed URL.");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new EmbedUrlValidationError("Embed URLs must use HTTPS and cannot contain username or password credentials.");
  }
  const hostname = url.hostname.toLowerCase();
  if (!allowedHosts.has(hostname)) {
    throw new EmbedUrlValidationError(
      allowedHosts.size
        ? `Embed host "${hostname}" is not approved. Add its exact hostname to PLAYBACK_EMBED_HOSTS.`
        : "No embed hosts are approved. Configure PLAYBACK_EMBED_HOSTS before adding embed sources.",
    );
  }

  return url.toString();
}
