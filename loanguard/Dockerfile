FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir anthropic
COPY loanguard ./loanguard
ENV HOST=0.0.0.0 PORT=8000
EXPOSE 8000
# Uses Claude if ANTHROPIC_API_KEY is set in the host's settings; otherwise the offline stand-in.
CMD ["python", "-m", "loanguard", "web"]
