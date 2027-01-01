FROM python:3.13-slim@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f
LABEL org.opencontainers.image.licenses="Apache-2.0 AND CC-BY-SA-3.0 AND OFL-1.1"
WORKDIR /app
COPY LICENSE NOTICE /app/
COPY najd_hami-*-py3-none-any.whl requirements.txt /tmp/
RUN python -m pip install --only-binary=:all: --disable-pip-version-check --no-cache-dir /tmp/najd_hami-*-py3-none-any.whl -r /tmp/requirements.txt && python -m pip check
COPY gateway /app/gateway
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HAMI_DETECTOR=hami HAMI_MODE=balanced
USER 65532:65532
EXPOSE 8769
HEALTHCHECK --interval=30s --timeout=5s CMD ["python","-c","import urllib.request;urllib.request.urlopen('http://127.0.0.1:8769/health',timeout=3)"]
ENTRYPOINT ["python","-B","gateway","--container"]
