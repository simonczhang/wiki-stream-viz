# Wiki Stream Viz

Real-time visualization of Wikipedia article edits using a streaming data pipeline.

## Architecture

```
Wikipedia SSE → Python Producer → Kafka → Apache Flink → Kafka → FastAPI WebSocket → D3.js
```

- **Producer** — Consumes Wikipedia's EventStreams SSE feed and publishes edit events to Kafka
- **Kafka** — Message bus (KRaft mode, no Zookeeper)
- **Flink** — Sliding window aggregation (5-min window, 10s slide) counting edits per article
- **Backend** — FastAPI WebSocket server that pushes top-25 articles to connected browsers
- **Frontend** — D3.js force-simulation bubble chart with real-time transitions

## Running

```bash
docker compose up --build
```

- **Frontend**: http://localhost:3000
- **Flink Dashboard**: http://localhost:8081
- **Backend health**: http://localhost:8000/health

## How It Works

1. The producer connects to `stream.wikimedia.org` and filters for English Wikipedia article edits
2. Edit events are published to the `wiki-edits` Kafka topic
3. Flink runs a continuous SQL query with a HOP window — counting edits per article over a 5-minute sliding window that advances every 10 seconds
4. Aggregated results are written to the `wiki-edits-aggregated` Kafka topic
5. The FastAPI backend consumes aggregated results and pushes the top-25 articles via WebSocket
6. The D3.js frontend renders bubbles where size = edit count, with smooth animations as articles rise and fall
