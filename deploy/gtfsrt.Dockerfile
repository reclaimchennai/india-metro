# The alert generator (scripts/gtfs_rt.py) builds its feeds with the official GTFS-Realtime bindings
# (scripts/rt/gtfs_realtime_pb2.py), which need the protobuf runtime. Same version as scripts/rt/requirements.txt.
FROM python:3.12-alpine
ARG PROTOBUF=7.36.2
RUN pip install --no-cache-dir protobuf==${PROTOBUF}
