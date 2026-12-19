-- For the loopback-only local stack after the Tarantula API has initialized its event table.
CREATE DATABASE IF NOT EXISTS tarantula_bi;

CREATE VIEW IF NOT EXISTS tarantula_bi.daily_events
DEFINER = CURRENT_USER SQL SECURITY DEFINER
AS
SELECT
    toDate(occurred_at) AS event_date_utc,
    name AS event_name,
    count() AS event_count,
    uniqExact(tuple(anonymous_id, session_id)) AS distinct_sessions_in_bucket
FROM tarantula.events
WHERE project_id = 'demo'
GROUP BY event_date_utc, event_name;

CREATE USER IF NOT EXISTS tarantula_bi_local
IDENTIFIED WITH sha256_password BY 'tarantula-bi-dev';

GRANT SELECT ON tarantula_bi.daily_events TO tarantula_bi_local;
