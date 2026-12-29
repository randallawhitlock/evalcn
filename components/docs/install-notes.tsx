import { pinnedAddress } from "./install";

/** What every install note says, whichever item it's about. */
export function InstallNotes({ name }: { name: string }) {
  return (
    <>
      To pin a release, end the command with{" "}
      <code className="[overflow-wrap:anywhere]">
        {pinnedAddress(name)}
      </code>{" "}
      instead, which needs Git installed. Either way, the CLI asks before it
      replaces a file you already have, such as <code>lib/utils.ts</code>. In a
      script, check that the files arrived: if nobody answers that question, the
      CLI stops without an error.
    </>
  );
}
