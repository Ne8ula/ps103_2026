FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libegl1 libglib2.0-0 ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY pipeline/pyproject.toml ./pipeline/
COPY pipeline/tutorialgen ./pipeline/tutorialgen
RUN pip install --no-cache-dir ./pipeline
COPY pipeline/demo/capture/home/x1c-wiper-mod-livestream-a21371 ./pipeline/demo/capture/home/x1c-wiper-mod-livestream-a21371
COPY web/dist ./web/dist
COPY deploy/invited.py ./deploy/invited.py
ENV TUTORIALGEN_HOME=/data/projects HF_HOME=/data/models TUTORIALGEN_API_WORKERS=1
EXPOSE 8080
CMD ["uvicorn","deploy.invited:create_host","--factory","--host","0.0.0.0","--port","8080","--no-access-log"]
