#!/bin/sh
set -eu
umask 077

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
runtime="$project_dir/.runtime/meko"
release_dir="$runtime/release"
data_dir="$runtime/data"
port=${FIXRELAY_MEKO_PORT:-17777}
version=1.20261126.1
hold=false

case "${1-}" in
  '') ;;
  --hold) hold=true ;;
  *) printf 'Usage: %s [--hold]\n' "$0" >&2; exit 1 ;;
esac

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) platform=darwin-arm64; sha=a0d0e4ca04ccb1755c9a4924cf8578e48f191f66a792b1b17ea15d241ed759ab ;;
  Linux-aarch64|Linux-arm64) platform=linux-arm64; sha=6fad2cf1a744d132519bb33551a4157509e964ee9cb249f29e5ce8b3765ff0b2 ;;
  Linux-x86_64) platform=linux-x64; sha=fb7ff5ea588108d184890b2ae1ad63198c302cb7eebfa89fbc5824e55a8d9d91 ;;
  *) printf 'The official Meko installer does not support this platform. Use Meko Cloud instead.\n' >&2; exit 1 ;;
esac
case "$port" in
  ''|*[!0-9]*) printf 'FIXRELAY_MEKO_PORT must be a TCP port.\n' >&2; exit 1 ;;
esac

binary="$release_dir/meko-$version/bin/meko"
archive_name="meko-$version-$platform.tar.gz"
archive="$release_dir/$archive_name"
base="https://github.com/yugabyte/meko/releases/download/meko-v$version"
mkdir -p "$release_dir" "$data_dir"

# macOS limits a Unix-socket path to 103 bytes. Keep the state here and give the
# release a shorter path through a private, per-project directory in /tmp.
if test "${#data_dir}" -gt 60; then
  if test -s "$runtime/socket-path"; then
    socket_dir=$(cat "$runtime/socket-path")
  else
    socket_dir=''
  fi
  if ! test -d "$socket_dir" || test "$(readlink "$socket_dir/data" || :)" != "$data_dir"; then
    socket_dir=$(mktemp -d /tmp/fixrelay-meko.XXXXXXXX)
    ln -s "$data_dir" "$socket_dir/data"
    printf '%s\n' "$socket_dir" >"$runtime/socket-path"
  fi
  data_dir="$socket_dir/data"
fi

verify_archive() {
  if command -v shasum >/dev/null; then
    printf '%s  %s\n' "$sha" "$1" | shasum -a 256 -c - >/dev/null
  else
    printf '%s  %s\n' "$sha" "$1" | sha256sum -c - >/dev/null
  fi
}

if ! test -f "$release_dir/.verified-$version-$platform" || ! test -x "$binary"; then
  if ! test -f "$archive" || ! verify_archive "$archive"; then
    printf 'Downloading official Meko for %s.\n' "$platform"
    curl --fail --silent --show-error --location --retry 2 --max-time 480 "$base/$archive_name" --output "$archive.part"
    verify_archive "$archive.part"
    mv "$archive.part" "$archive"
  fi
  tar -xzf "$archive" -C "$release_dir"
  touch "$release_dir/.verified-$version-$platform"
fi

if ! test -s "$runtime/pid" || ! kill -0 "$(cat "$runtime/pid")" 2>/dev/null; then
  nohup "$binary" serve --port "$port" --data-dir "$data_dir" >"$runtime/server.log" 2>&1 </dev/null &
  printf '%s\n' "$!" >"$runtime/pid"
fi

cd "$project_dir"
attempt=0
while test "$attempt" -lt 75; do
  if "$binary" status --data-dir "$data_dir" --json 2>/dev/null | node --input-type=module -e '
      import { readFileSync } from "node:fs";
      try {
        const reply = JSON.parse(readFileSync(0, "utf8"));
        process.exitCode = reply.running && reply.context_engine?.state === "ready" && reply.port === Number(process.argv[1]) ? 0 : 1;
      } catch { process.exitCode = 1; }' "$port" &&
    "$binary" token --data-dir "$data_dir" --json 2>/dev/null | node --input-type=module -e '
      import { readFileSync } from "node:fs";
      try {
        const reply = JSON.parse(readFileSync(0, "utf8"));
        if (typeof reply.token === "string" && reply.token) process.stdout.write(reply.token);
        else process.exitCode = 1;
      } catch { process.exitCode = 1; }' >"$runtime/token.part" && test -s "$runtime/token.part"; then
    mv "$runtime/token.part" "$runtime/token"
    if MEKO_MODE=local MEKO_URL="http://127.0.0.1:$port/mcp" MEKO_DATAPACK_ID='' MEKO_TOKEN='' MEKO_TOKEN_FILE="$runtime/token" \
      node --input-type=module -e 'import { createMekoMemory } from "./lib/meko.mjs"; await createMekoMemory().ready();' >"$runtime/check.log" 2>&1; then
      printf 'Meko ready at http://127.0.0.1:%s/mcp\n' "$port"
      printf 'Set MEKO_MODE=local, MEKO_URL to that endpoint, and MEKO_TOKEN_FILE to %s/token.\n' "$runtime"
      if "$hold"; then
        while kill -0 "$(cat "$runtime/pid")" 2>/dev/null; do sleep 5; done
        printf 'Meko stopped. See %s/server.log.\n' "$runtime" >&2
        exit 1
      fi
      exit 0
    fi
  fi
  if ! kill -0 "$(cat "$runtime/pid")" 2>/dev/null; then break; fi
  attempt=$((attempt + 1))
  sleep 1
done
printf 'Meko did not become ready. Inspect %s/server.log and %s/check.log.\n' "$runtime" "$runtime" >&2
exit 1
