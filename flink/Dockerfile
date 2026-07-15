FROM flink:1.19-java11

RUN mkdir -p /opt/flink/sql

# Download Kafka connector and JSON format JARs
RUN wget -q -P /opt/flink/lib \
    https://repo1.maven.org/maven2/org/apache/flink/flink-sql-connector-kafka/3.3.0-1.19/flink-sql-connector-kafka-3.3.0-1.19.jar && \
    wget -q -P /opt/flink/lib \
    https://repo1.maven.org/maven2/org/apache/flink/flink-json/1.19.1/flink-json-1.19.1.jar

COPY job.sql /opt/flink/sql/job.sql
