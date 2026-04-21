FROM python:3.11-slim

WORKDIR /app

# System deps for opencv-python-headless
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libsm6 libxrender1 libxext6 libgl1 \
    && rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy source
COPY . .

# Create data directory for SQLite
RUN mkdir -p /app/data

EXPOSE 5000

# Init DB then start gunicorn
CMD ["sh", "-c", "python -c 'import sys; sys.path.insert(0,\"..\"); from models.db import init_db; init_db()' && gunicorn app:app --bind 0.0.0.0:5000 --workers 2 --threads 4 --timeout 120 --preload --access-logfile - --error-logfile -"]
