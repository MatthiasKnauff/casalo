# Bankdienst: holt Kontoumsätze per FinTS (PIN/TAN) direkt von der Bank. Hilfsdienst in Python (python-fints) –
# nur aus Casalo erreichbar, kein Port nach außen, merkt sich nichts: PIN, Bankdaten und Dialogzustand kommen mit jeder Anfrage.
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY dienst.py .
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION PYTHONUNBUFFERED=1 TMPDIR=/tmp
EXPOSE 8000
USER nobody
CMD ["uvicorn", "dienst:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
