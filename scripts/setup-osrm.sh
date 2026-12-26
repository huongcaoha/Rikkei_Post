#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OSRM_DIR="${REPO_ROOT}/osrm-data"
PBF_FILE="${OSRM_DIR}/vietnam-latest.osm.pbf"
CELLS_FILE="${OSRM_DIR}/vietnam-latest.osrm.cells"
PBF_URL="https://download.geofabrik.de/asia/vietnam-latest.osm.pbf"
OSRM_IMAGE="osrm/osrm-backend:latest"

mkdir -p "${OSRM_DIR}"

if [ ! -s "${PBF_FILE}" ]; then
  echo "Downloading vietnam-latest.osm.pbf..."
  curl -L --fail "${PBF_URL}" -o "${PBF_FILE}"
fi

if [ ! -f "${CELLS_FILE}" ]; then
  docker run --rm -v "${OSRM_DIR}:/data" "${OSRM_IMAGE}" osrm-extract -p /opt/car.lua /data/vietnam-latest.osm.pbf
  docker run --rm -v "${OSRM_DIR}:/data" "${OSRM_IMAGE}" osrm-partition /data/vietnam-latest.osrm
  docker run --rm -v "${OSRM_DIR}:/data" "${OSRM_IMAGE}" osrm-customize /data/vietnam-latest.osrm
fi

echo "OSRM data ready in ${OSRM_DIR}"
