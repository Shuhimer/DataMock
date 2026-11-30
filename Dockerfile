FROM node:24-bookworm-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/build-ca.pem \
    if [ -f /etc/ssl/certs/build-ca.pem ]; then export NODE_EXTRA_CA_CERTS=/etc/ssl/certs/build-ca.pem; fi && npm ci
COPY docs/ /build/docs/
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 POLARS_MAX_THREADS=4
WORKDIR /opt/datamock
COPY backend/requirements.lock backend/requirements.lock
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/build-ca.pem \
    if [ -f /etc/ssl/certs/build-ca.pem ]; then export PIP_CERT=/etc/ssl/certs/build-ca.pem; fi && pip install --no-cache-dir -r backend/requirements.lock && useradd -m datamock
COPY --chown=datamock:datamock backend/app backend/app
COPY --chown=datamock:datamock templates templates
COPY --from=frontend /build/frontend/dist frontend/dist
RUN mkdir -p .artifacts/jobs && chown -R datamock:datamock .artifacts
USER datamock
EXPOSE 8000
HEALTHCHECK --interval=30s --start-period=10s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health',timeout=3)"
CMD ["python","-m","uvicorn","backend.app.main:app","--host","0.0.0.0","--port","8000","--workers","1"]
