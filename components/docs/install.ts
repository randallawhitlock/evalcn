import { SITE_URL } from "./site";

/** The public GitHub repository the shadcn CLI installs from. */
export const REPOSITORY = "randallawhitlock/evalcn";

/** The short name a project can give the registry on the docs site. */
export const NAMESPACE = "@evalcn";

/** The shadcn CLI version this repository builds with. */
export const SHADCN_VERSION = "4.24.0";

/** The tag a reader pins to for a release that doesn't move. */
export const RELEASE_TAG = "v0.9.0";

/** The command that teaches a project's components.json the short name. */
export function namespaceCommand(): string {
  return `pnpm dlx shadcn@${SHADCN_VERSION} registry add "${NAMESPACE}=${SITE_URL}/r/{name}.json"`;
}

/** The command that installs one registry item straight from GitHub. */
export function installCommand(name: string): string {
  return `pnpm dlx shadcn@${SHADCN_VERSION} add ${REPOSITORY}/${name}`;
}
