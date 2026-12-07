# GTFS-Realtime bindings and tests for `scripts/gtfs_rt.py`

| File | What |
|---|---|
| `gtfs-realtime.proto` | The GTFS-Realtime definition, copied unchanged from google/transit. Commit, date and checksum: `PROTO_VERSION`. |
| `gtfs_realtime_pb2.py` | The Python bindings `protoc` generates from it. Never edited by hand. |
| `requirements.txt` | The `protobuf` runtime the bindings need. |
| `test_gtfs_rt.py` | The tests. |
| `fixtures/published-2026-12-04/` | The notice files as published at `/service/<feed>.json` on 4 Dec 2026 (our own pages, one GET each). |

## Run the tests

```bash
python3 -m venv /tmp/gtfsrt-venv && /tmp/gtfsrt-venv/bin/pip install -r scripts/rt/requirements.txt
/tmp/gtfsrt-venv/bin/python scripts/rt/test_gtfs_rt.py
```

Offline. `TestAgainstExport` runs `npx tsx scripts/rt_index.ts --feeds <tmp>` (the index and the static feeds it is
read from) and checks every selector of every alert against those feeds' `agency.txt`, `routes.txt` and `stops.txt`;
it is skipped when node is not installed.

## Move to a newer proto

```bash
curl -o scripts/rt/gtfs-realtime.proto https://raw.githubusercontent.com/google/transit/<commit>/gtfs-realtime/proto/gtfs-realtime.proto
(cd scripts/rt && protoc --python_out=. gtfs-realtime.proto)
```

Then update `PROTO_VERSION`, and `requirements.txt` and `deploy/gtfsrt.Dockerfile` if `protoc` is newer than the
pinned runtime (the generated file refuses to load on an older `protobuf`; a test checks the three agree).
