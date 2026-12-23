import { RELEASE_TAG, REPOSITORY } from "./install";

/** What every install note says, whichever item it's about. */
export function InstallNotes({ name }: { name: string }) {
  return (
    <>
      To pin a release, add its tag to the address:{" "}
      <code className="[overflow-wrap:anywhere]">
        {`${REPOSITORY}/${name}#${RELEASE_TAG}`}
      </code>
      . The CLI needs Git installed, and asks before it replaces a file you
      already have, such as <code>lib/utils.ts</code>. In a script, check that
      the files arrived: if nobody answers, it stops without an error.
    </>
  );
}
