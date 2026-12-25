#!/usr/bin/env bash
# Usage: bash scripts/verify-t11-docker.sh  (builds infrastructure/docker/Dockerfile.web and smoke-tests port 8080 -> 18080)
set -euo pipefail

IMAGE_TAG="tax-web:phase00"
CONTAINER_NAME="tax-web-p00"
HOST_PORT="18080"
CONTAINER_PORT="8080"
DOCKERFILE="infrastructure/docker/Dockerfile.web"

cleanup() {
  docker rm -f "${CONTAINER_NAME}" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: docker CLI is not installed in this environment (Blocker B-01)." >&2
  exit 127
fi

echo "==> Building ${IMAGE_TAG} from ${DOCKERFILE}"
docker build -f "${DOCKERFILE}" -t "${IMAGE_TAG}" .

echo "==> Starting ${CONTAINER_NAME} on 127.0.0.1:${HOST_PORT}->${CONTAINER_PORT}"
docker rm -f "${CONTAINER_NAME}" >/dev/null 2>&1 || true
docker run --rm -d --name "${CONTAINER_NAME}" -p "${HOST_PORT}:${CONTAINER_PORT}" "${IMAGE_TAG}"

echo "==> Waiting for container HTTP readiness"
for i in $(seq 1 15); do
  if curl -fsS "http://127.0.0.1:${HOST_PORT}/" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo "==> Check 1: Image metadata"
docker image inspect "${IMAGE_TAG}" --format 'IMAGE_ID={{.Id}} SIZE_BYTES={{.Size}}'

echo "==> Check 2: Root index.html"
curl -fsS -o /tmp/t11-root.html -w "ROOT_STATUS=%{http_code}\n" "http://127.0.0.1:${HOST_PORT}/"
grep -qi "<html" /tmp/t11-root.html

echo "==> Check 3: SPA route fallback (/some/spa/route)"
curl -fsS -o /tmp/t11-spa.html -w "SPA_STATUS=%{http_code}\n" "http://127.0.0.1:${HOST_PORT}/some/spa/route"
grep -qi "<html" /tmp/t11-spa.html

echo "==> Check 4: /api/v1/health (expects 200 when API proxy is configured)"
curl -fsS -w "\nHEALTH_STATUS=%{http_code}\n" "http://127.0.0.1:${HOST_PORT}/api/v1/health"

echo "==> T-11 Docker smoke verification PASSED"
