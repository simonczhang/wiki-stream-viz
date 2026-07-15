import json
import time
from datetime import datetime, timezone

import requests
import sseclient
from kafka import KafkaProducer

WIKI_STREAM_URL = "https://stream.wikimedia.org/v2/stream/recentchange"
KAFKA_BOOTSTRAP = "kafka:9092"
TOPIC = "wiki-edits"


def create_producer():
    while True:
        try:
            producer = KafkaProducer(
                bootstrap_servers=KAFKA_BOOTSTRAP,
                value_serializer=lambda v: json.dumps(v).encode("utf-8"),
                key_serializer=lambda k: k.encode("utf-8") if k else None,
            )
            print("Connected to Kafka")
            return producer
        except Exception as e:
            print(f"Kafka not ready: {e}, retrying in 5s...")
            time.sleep(5)


def stream_edits(producer):
    response = requests.get(
        WIKI_STREAM_URL,
        stream=True,
        timeout=300,
        headers={
            "Accept": "text/event-stream",
            "User-Agent": "WikiStreamViz/1.0 (streaming data visualization project)",
        },
    )
    response.raise_for_status()
    print(f"SSE connection established (status {response.status_code})")
    client = sseclient.SSEClient(response)

    count = 0
    for event in client.events():
        if event.event != "message":
            continue

        try:
            data = json.loads(event.data)
        except json.JSONDecodeError:
            continue

        if data.get("type") != "edit" or data.get("namespace") != 0:
            continue

        if data.get("wiki") != "enwiki":
            continue

        ts = data.get("timestamp", int(time.time()))
        event_time = datetime.fromtimestamp(ts, tz=timezone.utc).strftime(
            "%Y-%m-%d %H:%M:%S"
        )

        message = {
            "title": data["title"],
            "user": data.get("user", "anonymous"),
            "wiki": data["wiki"],
            "event_time": event_time,
            "comment": data.get("comment", "")[:200],
            "title_url": data.get("title_url", ""),
        }

        producer.send(TOPIC, key=message["title"], value=message)
        count += 1
        if count % 50 == 0:
            print(f"Published {count} edit events")


def main():
    producer = create_producer()
    while True:
        try:
            print("Connecting to Wikipedia EventStreams...")
            stream_edits(producer)
        except Exception as e:
            import traceback
            print(f"Stream error: {e}")
            traceback.print_exc()
            print("Reconnecting in 5s...")
            time.sleep(5)


if __name__ == "__main__":
    main()
