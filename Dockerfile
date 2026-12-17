# Build only the React frontend with Node.
FROM node:24-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --include=optional
COPY index.html vite.config.js ./
COPY public/ public/
COPY src/ src/
RUN npm run build

# The final image contains Python, the built client and no Express/Node runtime.
FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 NODE_ENV=production
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt
COPY backend/ backend/
COPY --from=frontend /app/dist/ dist/
RUN useradd --system --uid 10001 --no-create-home buythedeep
USER buythedeep
EXPOSE 3001
CMD ["python", "-m", "gunicorn", "--config", "backend/gunicorn.conf.py", "backend.wsgi:app"]
