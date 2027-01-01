#!/bin/sh
# Starts the game on the internet (see Dockerfile). The disk belongs to root when it's new, and so does
# any save put there by hand, so it's handed over first. The game itself has no need to be root.
set -e
chown -R node:node "$DATA_DIR"
# `exec`, and nothing in between: when it's time to stop, the server has to be told itself.
exec setpriv --reuid=node --regid=node --init-groups node --import tsx server/index.ts
