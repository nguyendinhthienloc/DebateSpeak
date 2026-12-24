package org.debatespeak.authify.service;

import javax.sql.DataSource;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class DatabaseUpgradeRunner implements ApplicationRunner {
    private static final String VERSION = "20261224_authify_refresh_hash_reports_and_text_columns";

    private final DataSource dataSource;
    private final JdbcTemplate jdbc;

    public DatabaseUpgradeRunner(DataSource dataSource, JdbcTemplate jdbc) {
        this.dataSource = dataSource;
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        try (var connection = dataSource.getConnection()) {
            if (!"PostgreSQL".equalsIgnoreCase(connection.getMetaData().getDatabaseProductName())) return;
        }

        jdbc.execute("""
                CREATE TABLE IF NOT EXISTS debatespeak_schema_migrations (
                    version varchar(100) PRIMARY KEY,
                    applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """);
        Integer applied = jdbc.queryForObject(
                "select count(*) from debatespeak_schema_migrations where version = ?",
                Integer.class, VERSION);
        if (applied != null && applied > 0) return;

        jdbc.execute("ALTER TABLE IF EXISTS transcript_segments ALTER COLUMN text TYPE text");
        jdbc.execute("ALTER TABLE IF EXISTS account_suspensions ALTER COLUMN reason TYPE varchar(500)");
        jdbc.execute("ALTER TABLE IF EXISTS auth_sessions ALTER COLUMN current_token TYPE varchar(64)");
        jdbc.execute("ALTER TABLE IF EXISTS auth_sessions ALTER COLUMN previous_token TYPE varchar(64)");
        Boolean reportsExist = jdbc.queryForObject(
                "select to_regclass('feedback_reports') is not null", Boolean.class);
        if (Boolean.TRUE.equals(reportsExist)) {
            jdbc.execute("ALTER TABLE feedback_reports ADD COLUMN IF NOT EXISTS status varchar(16)");
            jdbc.update("""
                    update feedback_reports
                    set status = case
                        when body::jsonb -> 'summary' ->> 'status' = 'READY'
                          or body::jsonb -> 'language' ->> 'status' = 'READY'
                          or body::jsonb -> 'argument' ->> 'status' = 'READY'
                          or body::jsonb -> 'evidence' ->> 'status' = 'READY'
                          or body::jsonb -> 'practice' ->> 'status' = 'READY'
                        then 'READY'
                        else 'UNAVAILABLE'
                    end
                    where status is null
                    """);
        }
        Boolean sessionsExist = jdbc.queryForObject(
                "select to_regclass('auth_sessions') is not null", Boolean.class);
        if (Boolean.TRUE.equals(sessionsExist)) {
            jdbc.update("update auth_sessions set current_token = ?, previous_token = null, revoked = true",
                    "0".repeat(64));
        }
        jdbc.update("""
                insert into debatespeak_schema_migrations(version) values (?)
                on conflict (version) do nothing
                """, VERSION);
    }
}
