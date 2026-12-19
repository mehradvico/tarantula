. (Join-Path $PSScriptRoot 'TarantulaBuildImages.ps1')

function Get-TarantulaRemoteConsoleBuildScript {
    param([string]$RemoteDir,[string]$BuildId,[string]$ArchiveName,[string]$ConsoleNodeImage)
    $ConsoleNodeImage = Resolve-TarantulaConsoleNodeImage -Image $ConsoleNodeImage
    if ($RemoteDir -notmatch '^/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*$' -or $BuildId -notmatch '^[a-f0-9]{32}$' -or $ArchiveName -ne 'tarantula-console-source.tar.gz') { throw 'Unsafe remote console build target' }
    $template=@'
set -eu
cd '@@ROOT@@'
AVAILABLE=$(awk '/MemAvailable:/ {print $2}' /proc/meminfo)
DISK=$(df -Pk . | awk 'NR==2 {print $4}')
if [ "$AVAILABLE" -lt 1400000 ] || [ "$DISK" -lt 2000000 ]; then echo 'Insufficient safe build capacity; running console unchanged.'; exit 1; fi
BUILD_DIR='@@ROOT@@/.build/console-@@ID@@'
BUILDER='tarantula-console-builder-@@ID@@'
IMAGE='tarantula-console:build-@@ID@@'
test ! -e "$BUILD_DIR"
mkdir -p "$BUILD_DIR"
cleanup() {
  docker rm -f "$BUILDER" >/dev/null 2>&1 || true
  case "$BUILD_DIR" in '@@ROOT@@/.build/console-@@ID@@') rm -rf -- "$BUILD_DIR" ;; *) echo 'Unsafe cleanup refused';; esac
}
trap cleanup EXIT
tar --no-same-owner -xzf '@@ARCHIVE@@' -C "$BUILD_DIR"
echo '--> bounded console build:1GiB container,768MiB V8,1CPU'
docker run --rm --name "$BUILDER" --memory=1g --memory-swap=1g --cpus=1 --pids-limit=128 --oom-score-adj=1000 \
  -e NODE_OPTIONS=--max-old-space-size=768 -e npm_config_maxsockets=2 \
  -v "$BUILD_DIR:/app" -w /app @@NODE_IMAGE@@ sh -ec 'npm install --no-audit --no-fund; npx nuxt build'
test -s "$BUILD_DIR/.output/server/index.mjs"
cat > "$BUILD_DIR/Dockerfile.runtime" <<'TK_RUNTIME'
FROM @@NODE_IMAGE@@
WORKDIR /app
COPY .output ./.output
RUN mkdir -p /app/data && chown node:node /app/data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 TZ=Asia/Tehran
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
TK_RUNTIME
cat > "$BUILD_DIR/.dockerignore" <<'TK_IGNORE'
**
!.output/
!.output/**
!Dockerfile.runtime
TK_IGNORE
docker build -f "$BUILD_DIR/Dockerfile.runtime" -t "$IMAGE" "$BUILD_DIR"
docker image tag "$IMAGE" tarantula-console:latest
docker image rm "$IMAGE" >/dev/null
echo '--> bounded image ready; previous image retained'
'@
    return $template.Replace('@@ROOT@@',$RemoteDir).Replace('@@ID@@',$BuildId).Replace('@@ARCHIVE@@',$ArchiveName).Replace('@@NODE_IMAGE@@',$ConsoleNodeImage).Replace("`r`n","`n")
}
