#!/usr/bin/env bash
#
# Registry smoke test.
#
# Builds this registry, serves it locally, installs every registry item into a
# fresh Next.js app with the shadcn CLI, then typechecks and builds that app and
# lints the installed files with the rules the app came with.
#
# Usage: pnpm smoke
#
# Environment:
#   EVALCN_SMOKE_SRC_DIR=1       Create the app with --src-dir and expect the
#                                installed files under src/.
#   EVALCN_SMOKE_OFFLINE_INIT=1  Skip `shadcn init`, which needs ui.shadcn.com.
#                                Write a minimal components.json and
#                                lib/utils.ts instead, and serve the "utils"
#                                registry item from a local stand-in. Only for
#                                machines that cannot reach ui.shadcn.com; CI
#                                runs the real `shadcn init`.
#   EVALCN_SMOKE_PORT=3000       Port of the local registry server.
#   EVALCN_SMOKE_GITHUB_REF=     A full commit SHA or a tag. Install each item
#                                from GitHub at that ref, without --overwrite,
#                                the way the docs say to pin a release, instead
#                                of from the local server. Check out the same ref
#                                first: the installed files are checked against
#                                the local registry.json.
#   EVALCN_SMOKE_SITE=           The address of the live site, such as
#                                https://evalcn.vercel.app. Check that it serves
#                                the registry checked out here, then install
#                                each item from it as @evalcn/<name>, without
#                                --overwrite, the way the docs tell people to.
#                                shadcn's directory has to list that address.
#   EVALCN_SMOKE_KEEP=1          Keep the temporary directory for inspection.

set -euo pipefail

readonly CREATE_NEXT_APP_VERSION="16.5.3"
# When you change this, check that the CLI still asks "Would you like to overwrite": add_as_documented looks for that text.
readonly SHADCN_VERSION="4.24.0"
readonly READY_TIMEOUT_SECONDS=90
# How long the live site gets to finish deploying a change that just merged.
readonly DEPLOY_TIMEOUT_SECONDS=300
readonly GITHUB_REPO="randallawhitlock/evalcn"
readonly NAMESPACE="@evalcn"
readonly RETRY_SECONDS=15

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
readonly REPO_ROOT
readonly TEMPLATE_DIR="$REPO_ROOT/scripts/smoke"
readonly BUILT_REGISTRY="$REPO_ROOT/public/r/registry.json"

readonly REGISTRY_PORT="${EVALCN_SMOKE_PORT:-3000}"
LIVE_SITE="${EVALCN_SMOKE_SITE:-}"
readonly LIVE_SITE="${LIVE_SITE%/}"
readonly REGISTRY_BASE="${LIVE_SITE:-http://localhost:${REGISTRY_PORT}}/r"
readonly STUB_PORT="$((REGISTRY_PORT + 1))"
readonly SRC_DIR="${EVALCN_SMOKE_SRC_DIR:-0}"
readonly OFFLINE_INIT="${EVALCN_SMOKE_OFFLINE_INIT:-0}"
readonly KEEP="${EVALCN_SMOKE_KEEP:-0}"
readonly GITHUB_REF_TO_TEST="${EVALCN_SMOKE_GITHUB_REF:-}"

export NEXT_TELEMETRY_DISABLED=1

WORK_DIR=""
SERVER_PID=""
STUB_PID=""
CURRENT_STEP="setup"

step() {
  CURRENT_STEP="$1"
  printf '\n==> [smoke] %s\n' "$1"
}

fail() {
  printf '\n[smoke] FAIL (%s): %s\n' "$CURRENT_STEP" "$1" >&2
  exit 1
}

# Background servers are started with job control on, so each one leads its
# own process group, and stopping the group also stops the processes that
# pnpm spawned.
stop_process_group() {
  local pid="$1"
  [ -n "$pid" ] || return 0
  kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
}

cleanup() {
  local status=$?
  set +e
  stop_process_group "$STUB_PID"
  stop_process_group "$SERVER_PID"

  if [ "$status" -ne 0 ]; then
    printf '\n[smoke] FAILED during step: %s\n' "$CURRENT_STEP" >&2
    if [ -n "$WORK_DIR" ] && [ -s "$WORK_DIR/registry-server.log" ]; then
      printf '[smoke] Last lines of the registry server log:\n' >&2
      tail -n 20 "$WORK_DIR/registry-server.log" >&2
    fi
  fi

  if [ -n "$WORK_DIR" ]; then
    if [ "$KEEP" = "1" ]; then
      printf '[smoke] Kept %s\n' "$WORK_DIR"
    else
      rm -rf "$WORK_DIR"
    fi
  fi

  exit "$status"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Waits until a URL answers with a 2xx status, while the given process lives.
wait_for_url() {
  local url="$1" pid="$2" deadline=$((SECONDS + READY_TIMEOUT_SECONDS))
  until curl -fs -o /dev/null "$url"; do
    kill -0 "$pid" 2>/dev/null || fail "the server exited before $url responded"
    [ "$SECONDS" -lt "$deadline" ] ||
      fail "timed out after ${READY_TIMEOUT_SECONDS}s waiting for $url"
    sleep 1
  done
}

assert_port_free() {
  if curl -s -o /dev/null "http://localhost:$1/"; then
    fail "port $1 is already in use; stop that server or set EVALCN_SMOKE_PORT"
  fi
}

# "pairwise-compare" -> "PairwiseCompare"
pascal_case() {
  printf '%s' "$1" |
    awk -F- '{ for (i = 1; i <= NF; i++) printf "%s%s", toupper(substr($i, 1, 1)), substr($i, 2) }'
}

shadcn() {
  pnpm dlx "shadcn@$SHADCN_VERSION" "$@" </dev/null
}

# Installs one item the way the docs say to, so without --overwrite. The CLI
# asks before it replaces a file that differs, and exits 0 when nobody answers,
# so that question counts as a failure here. The files come over the internet and
# GitHub can refuse a request now and then, so a failed install gets one more try.
add_as_documented() {
  local address="$1" log="$WORK_DIR/shadcn-add.log" attempt
  for attempt in 1 2; do
    printf -- '--- shadcn add %s\n' "$address"
    if (cd "$APP_DIR" && shadcn add "$address" --yes) 2>&1 | tee "$log"; then
      if grep -q "Would you like to overwrite" "$log"; then
        fail "shadcn add $address stopped to ask about a file that differs"
      fi
      return 0
    fi
    if [ "$attempt" = "1" ]; then
      printf 'That failed. Trying once more in %ss.\n' "$RETRY_SECONDS"
      sleep "$RETRY_SECONDS"
    fi
  done
  fail "shadcn add $address failed twice; the item may be missing there, or the server refused the request"
}

if [ "$SRC_DIR" = "1" ]; then
  readonly SRC_ROOT="src/"
  readonly SRC_DIR_FLAG="--src-dir"
else
  readonly SRC_ROOT=""
  readonly SRC_DIR_FLAG="--no-src-dir"
fi

step "0/7 Check prerequisites"
for tool in node pnpm curl awk sed; do
  command -v "$tool" >/dev/null || fail "$tool is not installed"
done
printf 'node %s, pnpm %s, src dir: %s, offline init: %s\n' \
  "$(node --version)" "$(pnpm --version)" "$SRC_DIR" "$OFFLINE_INIT"
if [[ "$GITHUB_REF_TO_TEST" =~ [[:space:]] ]]; then
  fail "EVALCN_SMOKE_GITHUB_REF must not contain whitespace: \"$GITHUB_REF_TO_TEST\""
fi
if [ -n "$GITHUB_REF_TO_TEST" ] &&
  [ "$(git -C "$REPO_ROOT" rev-parse --verify --quiet "$GITHUB_REF_TO_TEST^{commit}")" != \
    "$(git -C "$REPO_ROOT" rev-parse --verify --quiet HEAD)" ]; then
  printf '[smoke] Warning: %s is not the commit checked out here, so the file checks may not match.\n' \
    "$GITHUB_REF_TO_TEST" >&2
fi
if [ -n "$LIVE_SITE" ] && [ -n "$GITHUB_REF_TO_TEST" ]; then
  fail "set EVALCN_SMOKE_SITE or EVALCN_SMOKE_GITHUB_REF, not both"
fi
if [ -n "$LIVE_SITE" ] && [ "$OFFLINE_INIT" = "1" ]; then
  fail "EVALCN_SMOKE_SITE needs ui.shadcn.com, so it can't run with EVALCN_SMOKE_OFFLINE_INIT"
fi
[ -n "$LIVE_SITE" ] || assert_port_free "$REGISTRY_PORT"
if [ "$OFFLINE_INIT" = "1" ]; then
  assert_port_free "$STUB_PORT"
fi
WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/evalcn-smoke.XXXXXX")"
readonly APP_DIR="$WORK_DIR/smoke-app"
printf 'Working directory: %s\n' "$WORK_DIR"

if [ -n "$LIVE_SITE" ]; then
  step "1/7 Build the registry, to compare with the live site"
  (cd "$REPO_ROOT" && pnpm registry:build)
else
  step "1/7 Build the registry and site, then serve them on port $REGISTRY_PORT"
  (cd "$REPO_ROOT" && pnpm build)
fi
[ -f "$BUILT_REGISTRY" ] || fail "$BUILT_REGISTRY was not generated"

if [ -z "$LIVE_SITE" ]; then
  set -m
  (cd "$REPO_ROOT" && PORT="$REGISTRY_PORT" exec pnpm start) \
    >"$WORK_DIR/registry-server.log" 2>&1 &
  SERVER_PID=$!
  set +m
  wait_for_url "$REGISTRY_BASE/registry.json" "$SERVER_PID"
  printf 'Registry is up at %s/registry.json\n' "$REGISTRY_BASE"
fi

ITEMS_TEXT="$(node -e '
  const registry = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
  for (const item of registry.items ?? []) console.log(item.name);
' "$BUILT_REGISTRY")"
ITEMS=()
while IFS= read -r name; do
  [ -n "$name" ] && ITEMS+=("$name")
done <<<"$ITEMS_TEXT"
[ "${#ITEMS[@]}" -gt 0 ] || fail "$BUILT_REGISTRY lists no items"
printf 'Registry items: %s\n' "${ITEMS[*]}"

for name in "${ITEMS[@]}"; do
  [ -f "$TEMPLATE_DIR/$name.tsx" ] ||
    fail "registry item \"$name\" has no smoke template at scripts/smoke/$name.tsx"
done

if [ -n "$LIVE_SITE" ]; then
  deadline=$((SECONDS + DEPLOY_TIMEOUT_SECONDS))
  for name in registry "${ITEMS[@]}"; do
    until curl -fsSL --retry 3 -o "$WORK_DIR/live.json" "$REGISTRY_BASE/$name.json" &&
      cmp -s "$WORK_DIR/live.json" "$REPO_ROOT/public/r/$name.json"; do
      [ "$SECONDS" -lt "$deadline" ] ||
        fail "$REGISTRY_BASE/$name.json did not load, or differs from this checkout; the site may not have deployed it"
      printf '%s.json does not match yet. Trying again in %ss.\n' "$name" "$RETRY_SECONDS"
      sleep "$RETRY_SECONDS"
    done
  done
  printf 'The live registry matches this checkout.\n'
fi

step "2/7 Create a Next.js $CREATE_NEXT_APP_VERSION app ($SRC_DIR_FLAG)"
(
  cd "$WORK_DIR" &&
    pnpm create "next-app@$CREATE_NEXT_APP_VERSION" smoke-app \
      --ts --tailwind --eslint --app "$SRC_DIR_FLAG" --import-alias "@/*" \
      --use-pnpm --yes --disable-git </dev/null
)
[ -f "$APP_DIR/package.json" ] || fail "create-next-app did not create $APP_DIR"
[ -f "$APP_DIR/${SRC_ROOT}app/page.tsx" ] ||
  fail "expected ${SRC_ROOT}app/page.tsx in the new app"

if [ "$OFFLINE_INIT" != "1" ]; then
  step "3/7 Initialize shadcn (shadcn@$SHADCN_VERSION init --defaults --yes)"
  (cd "$APP_DIR" && shadcn init --defaults --yes)
else
  step "3/7 Write a minimal shadcn configuration (offline: shadcn init skipped)"

  # The same lib/utils.ts that shadcn init writes.
  UTILS_SOURCE='import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
'
  mkdir -p "$APP_DIR/${SRC_ROOT}lib" "$WORK_DIR/offline-registry"
  printf '%s' "$UTILS_SOURCE" >"$APP_DIR/${SRC_ROOT}lib/utils.ts"

  cat >"$APP_DIR/components.json" <<EOF
{
  "\$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "${SRC_ROOT}app/globals.css",
    "baseColor": "",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
EOF
  (cd "$APP_DIR" && pnpm add clsx tailwind-merge </dev/null)

  # A stand-in for the "utils" item of the default shadcn registry, so that
  # registry items with registryDependencies: ["utils"] resolve offline. The
  # shadcn CLI reads the default registry location from REGISTRY_URL.
  node -e '
    const [file, source] = process.argv.slice(1);
    require("node:fs").writeFileSync(file, JSON.stringify({
      $schema: "https://ui.shadcn.com/schema/registry-item.json",
      name: "utils",
      type: "registry:lib",
      dependencies: ["clsx", "tailwind-merge"],
      files: [{ path: "lib/utils.ts", content: source, type: "registry:lib" }],
    }, null, 2));
  ' "$WORK_DIR/offline-registry/utils.json" "$UTILS_SOURCE"

  set -m
  node -e '
    const http = require("node:http");
    const fs = require("node:fs");
    const [file, port] = process.argv.slice(1);
    http.createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://localhost");
      const found = request.method === "GET" && pathname.endsWith("/utils.json");
      console.log(`${request.method} ${pathname} ${found ? 200 : 404}`);
      response.writeHead(found ? 200 : 404, { "content-type": "application/json" });
      response.end(found ? fs.readFileSync(file) : "{}");
    }).listen(Number(port), "127.0.0.1");
  ' "$WORK_DIR/offline-registry/utils.json" "$STUB_PORT" \
    >"$WORK_DIR/offline-registry.log" 2>&1 &
  STUB_PID=$!
  set +m
  export REGISTRY_URL="http://127.0.0.1:$STUB_PORT/r"
  wait_for_url "$REGISTRY_URL/styles/new-york-v4/utils.json" "$STUB_PID"
  printf 'Serving the offline "utils" stand-in at %s\n' "$REGISTRY_URL"
fi
[ -f "$APP_DIR/components.json" ] || fail "components.json is missing"

step "4/7 Install every registry item with shadcn add"
for name in "${ITEMS[@]}"; do
  if [ -n "$GITHUB_REF_TO_TEST" ]; then
    add_as_documented "$GITHUB_REPO/$name#$GITHUB_REF_TO_TEST"
  elif [ -n "$LIVE_SITE" ]; then
    add_as_documented "$NAMESPACE/$name"
    # The CLI looked the short name up in shadcn's directory and wrote its
    # address to components.json.
    grep -qF "\"$NAMESPACE\": \"$REGISTRY_BASE/{name}.json\"" "$APP_DIR/components.json" ||
      fail "shadcn's directory doesn't point $NAMESPACE at $REGISTRY_BASE"
  else
    printf -- '--- shadcn add %s\n' "$REGISTRY_BASE/$name.json"
    (cd "$APP_DIR" && shadcn add "$REGISTRY_BASE/$name.json" --yes --overwrite)
  fi
done
if [ "$OFFLINE_INIT" = "1" ]; then
  printf 'Offline registry requests:\n'
  cat "$WORK_DIR/offline-registry.log"
fi

step "5/7 Write app/page.tsx from the smoke templates"
mkdir -p "$APP_DIR/${SRC_ROOT}smoke"
IMPORTS=""
ELEMENTS=""
for name in "${ITEMS[@]}"; do
  destination="$APP_DIR/${SRC_ROOT}smoke/$name.tsx"
  sed 's#@/registry/evalcn/ui/#@/components/evalcn/#g' \
    "$TEMPLATE_DIR/$name.tsx" >"$destination"
  if grep -q '@/registry/' "$destination"; then
    fail "scripts/smoke/$name.tsx still references @/registry/ after rewriting"
  fi
  grep -q "\"@/components/evalcn/$name\"" "$destination" ||
    fail "scripts/smoke/$name.tsx must import \"@/registry/evalcn/ui/$name\""

  component="$(pascal_case "$name")Smoke"
  IMPORTS+="import $component from \"@/smoke/$name\";"$'\n'
  ELEMENTS+="      <$component />"$'\n'
done
cat >"$APP_DIR/${SRC_ROOT}app/page.tsx" <<EOF
${IMPORTS}
export default function Page() {
  return (
    <main className="mx-auto max-w-3xl space-y-10 p-6">
${ELEMENTS}    </main>
  );
}
EOF
cat "$APP_DIR/${SRC_ROOT}app/page.tsx"

step "6/7 Verify installed files, dependencies and imports"
node - "$BUILT_REGISTRY" "$APP_DIR" "$SRC_ROOT" "$REPO_ROOT/LICENSE" <<'EOF'
const fs = require("node:fs");
const path = require("node:path");

const [registryFile, appDir, srcRoot, licenseFile] = process.argv.slice(2);
const registry = JSON.parse(fs.readFileSync(registryFile, "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8"));
const license = fs.readFileSync(licenseFile, "utf8");
const config = JSON.parse(fs.readFileSync(path.join(appDir, "components.json"), "utf8"));
const installed = { ...pkg.dependencies, ...pkg.devDependencies };
const utilsAlias = config.aliases?.utils ?? "@/lib/utils";

const failures = [];
function check(ok, message) {
  console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
}

// "diff@^9" -> "diff", "@scope/name@1" -> "@scope/name"
function packageName(spec) {
  const at = spec.indexOf("@", 1);
  return at === -1 ? spec : spec.slice(0, at);
}

// Module specifiers of import, export ... from and import() in a source file.
function specifiers(source) {
  return [...source.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map(
    (match) => match[1]
  );
}

// The npm packages a source file imports: "diff", "@scope/name/sub" -> "@scope/name".
function packageImports(source) {
  return specifiers(source)
    .filter((s) => !s.startsWith(".") && !s.startsWith("@/") && !s.startsWith("node:"))
    .map((s) => s.split("/").slice(0, s.startsWith("@") ? 2 : 1).join("/"));
}

function checkPackageImports(file, source) {
  for (const name of new Set(packageImports(source))) {
    check(name in installed, `${file}: imported package ${name} is installed`);
  }
}

const prefix = "@components/evalcn/";

for (const item of registry.items) {
  for (const file of item.files ?? []) {
    const target = file.target ?? "";
    check(
      target.startsWith(prefix),
      `${item.name}: target ${target} is under ${prefix}`
    );
    if (!target.startsWith(prefix)) continue;

    const relative = `${srcRoot}components/evalcn/${target.slice(prefix.length)}`;
    const absolute = path.join(appDir, relative);
    const exists = fs.existsSync(absolute);
    check(exists, `${item.name}: installed at ${relative}`);
    if (srcRoot) {
      const outside = `components/evalcn/${target.slice(prefix.length)}`;
      check(!fs.existsSync(path.join(appDir, outside)), `${item.name}: nothing installed at ${outside}`);
    }
    if (!exists) continue;

    const source = fs.readFileSync(absolute, "utf8");
    // Every line of LICENSE must survive installation, in order: the
    // copyright notice, the permission grant and the warranty disclaimer.
    const commentText = source
      .split("\n")
      .map((line) => line.replace(/^\s*\*\s?/, "").trimEnd())
      .join("\n")
      .replace(/\s+/g, " ");
    let from = 0;
    const missing = [];
    for (const paragraph of license.split(/\n\s*\n/)) {
      const text = paragraph.replace(/\s+/g, " ").trim();
      if (!text) continue;
      const at = commentText.indexOf(text, from);
      if (at === -1) missing.push(text.slice(0, 60));
      else from = at + text.length;
    }
    check(
      missing.length === 0,
      `${relative} keeps the complete MIT license text${missing.length ? ` (missing: ${missing.join(" | ")})` : ""}`
    );
    check(!source.includes("registry/evalcn"), `${relative} does not import registry paths`);
    for (const specifier of specifiers(source).filter((s) => /(^|\/)utils$/.test(s))) {
      check(
        specifier === utilsAlias,
        `${relative} imports utils from the consumer alias ${utilsAlias} (found ${specifier})`
      );
    }
    checkPackageImports(relative, source);
  }

  for (const dependency of item.dependencies ?? []) {
    const name = packageName(dependency);
    check(name in (pkg.dependencies ?? {}), `${item.name}: ${name} is in package.json dependencies`);
    // A declared major range (name@^N...) must install that major version.
    const major = /@\^?(\d+)/.exec(dependency.slice(1))?.[1];
    if (major) {
      const installedPkg = path.join(appDir, "node_modules", name, "package.json");
      const version = fs.existsSync(installedPkg)
        ? JSON.parse(fs.readFileSync(installedPkg, "utf8")).version
        : "missing";
      check(
        version.split(".")[0] === major,
        `${item.name}: installed ${name} ${version} matches the declared ${dependency}`
      );
    }
  }

  // cssVars must land in the consumer's stylesheet, under :root for light
  // and under .dark for dark.
  for (const [theme, vars] of Object.entries(item.cssVars ?? {})) {
    if (Object.keys(vars).length === 0) continue;
    const selector = theme === "dark" ? ".dark" : theme === "light" ? ":root" : null;
    if (selector === null) {
      check(false, `${item.name}: cssVars theme "${theme}" is not light or dark`);
      continue;
    }
    const cssFile = path.join(appDir, config.tailwind?.css ?? `${srcRoot}app/globals.css`);
    const css = fs.existsSync(cssFile) ? fs.readFileSync(cssFile, "utf8") : "";
    const escaped = selector.replace(/[.]/g, "\\.");
    const block = [...css.matchAll(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, "g"))]
      .map((match) => match[1])
      .join("\n");
    for (const name of Object.keys(vars)) {
      check(
        new RegExp(`--${name}\\s*:`).test(block),
        `${item.name}: cssVar --${name} is under ${selector} (${theme}) in ${config.tailwind?.css ?? "globals.css"}`
      );
    }
  }

  if ((item.registryDependencies ?? []).includes("utils")) {
    const utilsRelative = utilsAlias.startsWith("@/")
      ? `${srcRoot}${utilsAlias.slice(2)}.ts`
      : null;
    const utilsFile = utilsRelative && path.join(appDir, utilsRelative);
    const ok = Boolean(utilsFile && fs.existsSync(utilsFile));
    check(ok, `${item.name}: registry dependency "utils" is at ${utilsRelative ?? utilsAlias}`);
    if (ok) {
      const source = fs.readFileSync(utilsFile, "utf8");
      console.log(source.trim().replace(/^/gm, "       | "));
      // shadcn styles ship different utils files: a clsx + tailwind-merge
      // wrapper, or a re-export from the "cn" package.
      check(
        /export\s+(?:function\s+cn\b|(?:const|let)\s+cn\b|\{[^}]*\bcn\b[^}]*\})/.test(source),
        `${utilsRelative} exports cn`
      );
      checkPackageImports(utilsRelative, source);
    }
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} installation check(s) failed.`);
  process.exit(1);
}
EOF

step "7/7 Typecheck, lint and build the app"
(cd "$APP_DIR" && pnpm exec tsc --noEmit)
printf 'tsc --noEmit passed\n'
# Only the installed files: the rest of the app isn't ours to keep clean.
(cd "$APP_DIR" && pnpm exec eslint --max-warnings=0 "${SRC_ROOT}components/evalcn")
printf 'eslint passed on %scomponents/evalcn\n' "$SRC_ROOT"
(cd "$APP_DIR" && pnpm build)

CURRENT_STEP="done"
printf '\n[smoke] PASS: installed %s into a fresh Next.js app (%s); tsc, eslint and next build passed.\n' \
  "${ITEMS[*]}" "$SRC_DIR_FLAG"
