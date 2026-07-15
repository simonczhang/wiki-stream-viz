-- Source: raw Wikipedia edit events from Kafka
CREATE TABLE wiki_edits (
    title       STRING,
    `user`      STRING,
    wiki        STRING,
    event_time  TIMESTAMP(3),
    `comment`   STRING,
    title_url   STRING,
    WATERMARK FOR event_time AS event_time - INTERVAL '10' SECOND
) WITH (
    'connector' = 'kafka',
    'topic' = 'wiki-edits',
    'properties.bootstrap.servers' = 'kafka:9092',
    'properties.group.id' = 'flink-wiki-consumer',
    'scan.startup.mode' = 'latest-offset',
    'format' = 'json',
    'json.timestamp-format.standard' = 'SQL'
);

-- Sink: aggregated edit counts per article, windowed
CREATE TABLE wiki_edits_aggregated (
    title        STRING,
    edit_count   BIGINT,
    window_start TIMESTAMP(3),
    window_end   TIMESTAMP(3)
) WITH (
    'connector' = 'kafka',
    'topic' = 'wiki-edits-aggregated',
    'properties.bootstrap.servers' = 'kafka:9092',
    'format' = 'json',
    'json.timestamp-format.standard' = 'SQL'
);

-- Sliding window: 5-minute window, slides every 10 seconds
-- Counts edits per article within each window
INSERT INTO wiki_edits_aggregated
SELECT
    title,
    COUNT(*) AS edit_count,
    HOP_START(event_time, INTERVAL '10' SECOND, INTERVAL '5' MINUTE) AS window_start,
    HOP_END(event_time, INTERVAL '10' SECOND, INTERVAL '5' MINUTE) AS window_end
FROM wiki_edits
GROUP BY
    title,
    HOP(event_time, INTERVAL '10' SECOND, INTERVAL '5' MINUTE);
