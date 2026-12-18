#!/bin/bash
# sign what GitHub built:  ./sign.sh <folder with gn-plus.p12 and gn-plus.pass>   (the owner has them; never put them in here)
set -e; K=$(cd "$1" && pwd); O=$(mktemp -d); git fetch -q origin +android-out:refs/remotes/origin/android-out; git archive origin/android-out | tar -x -C "$O"
java -jar "$O/apksigner.jar" sign --ks "$K/gn-plus.p12" --ks-type pkcs12 --ks-key-alias gnplus --ks-pass "file:$K/gn-plus.pass" --min-sdk-version 24 --out "$O/gn-plus.apk" "$O/app-release-unsigned.apk"
java -jar "$O/apksigner.jar" verify --print-certs "$O/gn-plus.apk" | grep 'certificate SHA-256'
mkdir -p signed; cp "$O/gn-plus.apk" signed/; echo 'signed/gn-plus.apk is ready. Put it in the branch main as gn-plus.apk, then push it here to see it on a pretend phone'
