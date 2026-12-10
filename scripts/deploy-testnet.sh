#!/usr/bin/env bash
# Deploy the beam package and the refract realm to a Gno.land testnet.
#
#   GNOKEY_HOME=~/.config/gno KEY=mykey ./scripts/deploy-testnet.sh
#
# The realm paths are under the deployer's address namespace, so KEY must be
# the key whose address appears in gno/*/gnomod.toml. Needs ~15 GNOT on the
# account (storage deposits are ~10 GNOT; gas is a fraction of one).
set -euo pipefail
cd "$(dirname "$0")/../gno"

CHAIN_ID=${CHAIN_ID:-onyx-1}
REMOTE=${REMOTE:-https://rpc.onyx.testnets.gno.land:443}
KEY=${KEY:-pixelcraft}
HOME_ARGS=()
[ -n "${GNOKEY_HOME:-}" ] && HOME_ARGS=(-home "$GNOKEY_HOME")
PASS_ARGS=()
[ -n "${PASSWORD_FILE:-}" ] && PASS_ARGS=(-insecure-password-stdin)

beam=$(sed -n 's/^module = "\(.*\)"/\1/p' p/beam/gnomod.toml)
realm=$(sed -n 's/^module = "\(.*\)"/\1/p' r/refract/gnomod.toml)

addpkg() {
  local dir=$1 path=$2
  echo "== addpkg $path"
  local tmp; tmp=$(mktemp -d)
  cp "$dir"/*.gno "$dir"/gnomod.toml "$tmp"/
  if [ -n "${PASSWORD_FILE:-}" ]; then
    gnokey maketx addpkg -pkgdir "$tmp" -pkgpath "$path" -gas-fee 1000000ugnot -gas-wanted 300000000 \
      -broadcast -chainid "$CHAIN_ID" -remote "$REMOTE" "${HOME_ARGS[@]}" "${PASS_ARGS[@]}" "$KEY" < "$PASSWORD_FILE"
  else
    gnokey maketx addpkg -pkgdir "$tmp" -pkgpath "$path" -gas-fee 1000000ugnot -gas-wanted 300000000 \
      -broadcast -chainid "$CHAIN_ID" -remote "$REMOTE" "${HOME_ARGS[@]}" "$KEY"
  fi
  rm -rf "$tmp"
}

if gnokey query vm/qfile -data "$beam" -remote "$REMOTE" >/dev/null 2>&1; then
  echo "== $beam already on chain"
else
  addpkg p/beam "$beam"
fi
addpkg r/refract "$realm"

echo "== verify"
gnokey query vm/qrender -data "$realm:api/state" -remote "$REMOTE" | head -c 300; echo
