import asyncio
import json
from collections import defaultdict

from aiokafka import AIOKafkaConsumer
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()

TOP_N = 25
article_counts: dict[str, int] = defaultdict(int)
connected_clients: set[WebSocket] = set()
latest_snapshot: list[dict] = []


async def kafka_consumer():
    global latest_snapshot

    consumer = None
    while consumer is None:
        try:
            consumer = AIOKafkaConsumer(
                "wiki-edits-aggregated",
                bootstrap_servers="kafka:9092",
                group_id="backend-consumer",
                value_deserializer=lambda v: json.loads(v.decode("utf-8")),
                auto_offset_reset="latest",
            )
            await consumer.start()
            print("Connected to Kafka")
        except Exception as e:
            print(f"Kafka not ready: {e}, retrying in 5s...")
            consumer = None
            await asyncio.sleep(5)

    try:
        async for msg in consumer:
            data = msg.value
            title = data.get("title", "")
            edit_count = data.get("edit_count", 0)
            window_end = data.get("window_end", "")

            article_counts[title] = max(article_counts[title], edit_count)

            sorted_articles = sorted(
                article_counts.items(), key=lambda x: x[1], reverse=True
            )[:TOP_N]

            latest_snapshot = [
                {"title": title, "count": count, "window_end": window_end}
                for title, count in sorted_articles
            ]

            if connected_clients:
                payload = json.dumps(latest_snapshot)
                dead = set()
                for ws in connected_clients:
                    try:
                        await ws.send_text(payload)
                    except Exception:
                        dead.add(ws)
                connected_clients.difference_update(dead)
    finally:
        await consumer.stop()


@app.on_event("startup")
async def startup():
    asyncio.create_task(kafka_consumer())


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    connected_clients.add(ws)

    if latest_snapshot:
        await ws.send_text(json.dumps(latest_snapshot))

    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        connected_clients.discard(ws)


@app.get("/health")
async def health():
    return {"status": "ok", "clients": len(connected_clients)}
