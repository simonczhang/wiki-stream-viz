# Wiki Stream Viz

A **real-time streaming data pipeline** that ingests live Wikipedia edit events, processes them through a distributed stream processing engine, and renders an interactive visualization in the browser — all running locally via Docker.

![Pipeline](https://img.shields.io/badge/Pipeline-Kafka%20→%20Flink%20→%20WebSocket-blue)
![Status](https://img.shields.io/badge/Status-Live%20Streaming-brightgreen)

---

![Dashboard Screenshot](docs/dashboard.png)

---

## Technical Architecture

```
Wikipedia SSE Feed
       │
       ▼
┌──────────────┐     ┌───────────────────┐     ┌──────────────────────┐
│   Producer   │────▶│   Apache Kafka    │────▶│    Apache Flink      │
│  (Python)    │     │   (KRaft Mode)    │     │  (Sliding Window     │
│              │     │                   │     │   Aggregation)       │
│  SSE Client  │     │  Distributed      │     │                      │
│  Event       │     │  Message Broker   │     │  5-min HOP Window    │
│  Filtering   │     │  Topic-based      │     │  10s Slide Interval  │
└──────────────┘     │  Partitioning     │     └──────────┬───────────┘
                     └───────────────────┘                │
                                                          ▼
┌──────────────┐     ┌───────────────────┐     ┌──────────────────────┐
│   D3.js      │◀────│   FastAPI         │◀────│   Apache Kafka       │
│  Frontend    │     │   Backend         │     │  (Aggregated Topic)  │
│              │     │                   │     │                      │
│  Force       │     │  Async WebSocket  │     │  Processed Results   │
│  Simulation  │     │  Server           │     │  Stream              │
│  Bubble Chart│     │  Real-time Push   │     │                      │
└──────────────┘     └───────────────────┘     └──────────────────────┘
```

### Pipeline Components

**1. Data Ingestion — Event-Driven Producer**

A Python service connects to the **Wikimedia EventStreams API** using **Server-Sent Events (SSE)**, a real-time push protocol. The producer filters the raw event stream for English Wikipedia (`enwiki`) article edits (`namespace=0`), transforms the payload into a structured JSON schema, and publishes each event to **Apache Kafka** using **key-based partitioning** on the article title. This ensures all edits for a given article are routed to the same Kafka partition, preserving **event ordering** per entity.

**2. Message Broker — Apache Kafka (KRaft Mode)**

Kafka serves as the **distributed message broker** and central **event backbone** of the pipeline. It runs in **KRaft consensus mode** — Kafka's native Raft-based metadata management that eliminates the dependency on Apache ZooKeeper. Two topics are provisioned at startup:
- `wiki-edits` — raw edit events (3 partitions)
- `wiki-edits-aggregated` — processed windowed aggregations (3 partitions)

Kafka decouples the producer from downstream consumers, enabling **independent scaling**, **fault tolerance**, and **replay capability**.

**3. Stream Processing — Apache Flink SQL**

**Apache Flink** performs **stateful stream processing** using a **Flink SQL** job. The job defines a **sliding window aggregation** (also known as a **HOP window**) with a 5-minute window size and a 10-second slide interval. This means Flink continuously computes edit counts per article over the last 5 minutes, emitting updated results every 10 seconds.

Key Flink concepts used:
- **Event-time processing** with **watermarks** (`WATERMARK FOR event_time AS event_time - INTERVAL '10' SECOND`) to handle **out-of-order events** and **late arrivals**
- **HOP window function** for overlapping **sliding window aggregation**
- **Kafka connector** for both source and sink tables using the **Flink SQL Kafka connector**
- **Distributed execution** across a **JobManager** (coordinator) and **TaskManager** (worker) cluster

**4. Real-Time API — FastAPI Async WebSocket Server**

A **FastAPI** backend runs an **asynchronous Kafka consumer** (`aiokafka`) that reads from the aggregated topic and maintains an **in-memory snapshot** of the top 25 most-edited articles. Connected browser clients receive updates via **WebSocket** push — no polling. The server tracks connected clients and handles **graceful disconnection** and **dead client cleanup**.

**5. Interactive Visualization — D3.js Force Simulation**

The frontend renders a **D3.js force-directed bubble chart** where each bubble represents a Wikipedia article and its size maps to the edit count. A **force simulation** handles collision detection and positioning. The UI also includes:
- A ranked **bar chart** of top articles by edit frequency
- A **live event feed** showing the 5 most recent edits as a scrolling queue
- All article references are **clickable links** to the actual Wikipedia pages
- **Viewport-aware dynamic sizing** that scales bubbles based on screen dimensions and article count

---

## Tech Stack

| Layer | Technology |
|---|---|
| Ingestion | Python, SSE Client, Kafka Producer API |
| Message Broker | Apache Kafka 3.7 (KRaft mode) |
| Stream Processing | Apache Flink 1.19 (Flink SQL, HOP windows, watermarks) |
| Backend API | FastAPI, aiokafka, async WebSocket |
| Frontend | D3.js (force simulation), vanilla JS, nginx |
| Infrastructure | Docker Compose, multi-container orchestration |

---

## Getting Started

### Prerequisites

- **Docker Desktop** — [download here](https://www.docker.com/products/docker-desktop/). This is the only dependency. Docker Desktop includes both `docker` and `docker compose`.
  - After installing, make sure Docker Desktop is **running** (you should see the whale icon in your system tray / menu bar)
  - Recommended: allocate at least **4 GB RAM** to Docker (Settings → Resources → Memory). Flink + Kafka are memory-hungry.

### Start the Pipeline

```bash
# 1. Clone the repository
git clone https://github.com/simonczhang/wiki-stream-viz.git
cd wiki-stream-viz

# 2. Start all services
docker compose up --build
```

This will build and launch 7 containers:

| Container | Purpose | Startup Time |
|---|---|---|
| `kafka` | Message broker | ~10s |
| `init-kafka` | Creates Kafka topics, then exits | ~5s |
| `producer` | Ingests Wikipedia SSE stream → Kafka | ~15s |
| `flink-jobmanager` | Flink cluster coordinator | ~15s |
| `flink-taskmanager` | Flink worker node | ~20s |
| `flink-sql-submit` | Submits the SQL job to Flink, then exits | ~30-60s |
| `backend` | FastAPI WebSocket server | ~10s |
| `frontend` | nginx serving the D3.js app | ~2s |

Wait until you see `SQL job submitted.` in the logs — this means the full pipeline is active. Data should appear in the browser within 10-20 seconds after that.

### Access the App

| URL | Description |
|---|---|
| [http://localhost:3000](http://localhost:3000) | Live visualization dashboard |
| [http://localhost:8081](http://localhost:8081) | Flink Web UI (job status, metrics) |
| [http://localhost:8000/health](http://localhost:8000/health) | Backend health check |

### Stop the Pipeline

```bash
docker compose down
```

To also remove stored data volumes:

```bash
docker compose down -v
```

### Troubleshooting

| Issue | Fix |
|---|---|
| No bubbles appearing | Wait 30-60s after `SQL job submitted.` for Flink to fill its first window |
| Port conflict (e.g. 3000, 8000, 8081) | Stop other containers using those ports: `docker ps` then `docker stop <id>` |
| Flink job fails | Check logs: `docker compose logs flink-sql-submit`. Ensure Docker has enough memory (4GB+) |
| Producer keeps reconnecting | Wikipedia's SSE endpoint occasionally drops connections — the producer auto-reconnects |

---

## Project Structure

```
wiki-stream-viz/
├── docker-compose.yml          # Multi-container orchestration (7 services)
├── producer/
│   ├── Dockerfile
│   └── producer.py             # SSE consumer → Kafka producer
├── flink/
│   ├── Dockerfile              # Flink image + Kafka connector JARs
│   └── job.sql                 # Flink SQL: source, sink, HOP window query
├── backend/
│   ├── Dockerfile
│   └── server.py               # FastAPI async WebSocket + Kafka consumer
└── frontend/
    ├── index.html
    ├── app.js                  # D3.js force simulation + bar chart + live feed
    └── style.css               # Observatory-themed dark UI
```
