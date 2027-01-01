/** The public GitHub repository, which the shadcn CLI can install a pinned release from. */
export const REPOSITORY = "randallawhitlock/evalcn";

/** The registry's name in shadcn's public directory. It serves the files on the docs site. */
export const NAMESPACE = "@evalcn";

/** The shadcn CLI version this repository builds with. */
export const SHADCN_VERSION = "4.24.0";

/** The tag a reader pins to for a release that doesn't move. */
export const RELEASE_TAG = "v0.9.0";

/** The command that installs the current version of one registry item. */
export function installCommand(name: string): string {
  return `pnpm dlx shadcn@${SHADCN_VERSION} add ${NAMESPACE}/${name}`;
}

/** The address that installs one registry item as it was in the pinned release. */
export function pinnedAddress(name: string): string {
  return `${REPOSITORY}/${name}#${RELEASE_TAG}`;
}
