# Pure configuration only: importing this file never contacts Docker or a registry.
function Resolve-TarantulaConsoleNodeImage {
    param([string]$Image)
    if ([string]::IsNullOrWhiteSpace($Image)) { $Image = $env:TARANTULA_NODE_IMAGE }
    if ([string]::IsNullOrWhiteSpace($Image)) { $Image = 'public.ecr.aws/docker/library/node:24-alpine' }
    # This value also enters a remote shell/Dockerfile. Accept only the two official
    # publishers, the existing Node tag and an optional immutable digest.
    if ($Image -cnotmatch '\A(?:public\.ecr\.aws/docker/library/node|docker\.io/library/node|node):24-alpine(?:@sha256:[a-f0-9]{64})?\z') {
        throw 'ConsoleNodeImage must be the official Node 24 Alpine image on ECR Public or Docker Hub, optionally pinned by sha256 digest.'
    }
    return $Image
}
