package org.debatespeak.authify;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.debatespeak.authify.service.DatabaseUpgradeRunner;

import static org.assertj.core.api.Assertions.assertThat;

@EnabledIfSystemProperty(named = "speech.pgPort", matches = "\\d+")
class PostgresMigrationIntegrationTests {
    private static final UUID FAMILY_ID = UUID.fromString("c54b1371-2e7d-4ef3-a4d5-e5b8f5a4b341");
    private static final UUID READY_REPORT_ID = UUID.fromString("3e8ee7ca-35a6-4f36-a860-004132ec7f01");
    private static final UUID UNAVAILABLE_REPORT_ID = UUID.fromString("44730fc1-d65d-4d32-8b66-3b191e62ab42");
    private static final String MIGRATION_VERSION = "20261224_authify_refresh_hash_reports_and_text_columns";

    @Test
    void upgradesLegacyColumnsAndRevokesLegacyRefreshSecrets() throws Exception {
        int port = Integer.parseInt(System.getProperty("speech.pgPort"));
        String url = "jdbc:postgresql://127.0.0.1:" + port + "/speech_test";
        String password = System.getenv().getOrDefault("POSTGRES_PASSWORD", "");
        var admin = new JdbcTemplate(dataSource(url, password));
        String schema = "authify_upgrade_" + UUID.randomUUID().toString().replace("-", "");
        admin.execute("create schema " + schema);

        try {
            var migrationDataSource = dataSource(url + "?currentSchema=" + schema, password);
            var jdbc = new JdbcTemplate(migrationDataSource);
            createLegacySchema(jdbc);

            var runner = new DatabaseUpgradeRunner(migrationDataSource, jdbc);
            runner.run(new DefaultApplicationArguments(new String[0]));

            assertThat(columnType(jdbc, schema, "transcript_segments", "text")).isEqualTo("text");
            assertThat(columnLength(jdbc, schema, "account_suspensions", "reason")).isEqualTo(500);
            assertThat(columnLength(jdbc, schema, "auth_sessions", "current_token")).isEqualTo(64);
            assertThat(columnLength(jdbc, schema, "auth_sessions", "previous_token")).isEqualTo(64);
            assertThat(jdbc.queryForObject(
                    "select current_token from auth_sessions where family_id = ?", String.class, FAMILY_ID))
                    .isEqualTo("0".repeat(64));
            assertThat(jdbc.queryForObject(
                    "select previous_token from auth_sessions where family_id = ?", String.class, FAMILY_ID))
                    .isNull();
            assertThat(jdbc.queryForObject(
                    "select revoked from auth_sessions where family_id = ?", Boolean.class, FAMILY_ID))
                    .isTrue();
            assertThat(jdbc.queryForObject(
                    "select status from feedback_reports where id = ?", String.class, READY_REPORT_ID))
                    .isEqualTo("READY");
            assertThat(jdbc.queryForObject(
                    "select status from feedback_reports where id = ?", String.class, UNAVAILABLE_REPORT_ID))
                    .isEqualTo("UNAVAILABLE");

            runner.run(new DefaultApplicationArguments(new String[0]));
            assertThat(jdbc.queryForObject(
                    "select count(*) from debatespeak_schema_migrations where version = ?",
                    Integer.class, MIGRATION_VERSION))
                    .isEqualTo(1);
        } finally {
            admin.execute("drop schema " + schema + " cascade");
        }
    }

    private static DriverManagerDataSource dataSource(String url, String password) {
        var dataSource = new DriverManagerDataSource();
        dataSource.setDriverClassName("org.postgresql.Driver");
        dataSource.setUrl(url);
        dataSource.setUsername("postgres");
        dataSource.setPassword(password);
        return dataSource;
    }

    private static void createLegacySchema(JdbcTemplate jdbc) {
        jdbc.execute("create table transcript_segments (text varchar(500))");
        jdbc.execute("create table account_suspensions (reason varchar(255))");
        jdbc.execute("""
                create table auth_sessions (
                    family_id uuid primary key,
                    current_token varchar(255) not null,
                    previous_token varchar(255),
                    revoked boolean not null
                )
                """);
        jdbc.execute("""
                create table feedback_reports (
                    id uuid primary key,
                    room_id uuid not null,
                    user_id uuid not null,
                    job_id uuid not null,
                    body text not null,
                    created_at timestamptz not null default current_timestamp
                )
                """);
        jdbc.update("insert into auth_sessions values (?, ?, ?, false)",
                FAMILY_ID, "legacy-current-refresh-secret-" + "c".repeat(160),
                "legacy-previous-refresh-secret-" + "p".repeat(150));
        jdbc.update("insert into feedback_reports (id, room_id, user_id, job_id, body) values (?, ?, ?, ?, ?)",
                READY_REPORT_ID, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "{\"summary\":{\"status\":\"READY\"}}");
        jdbc.update("insert into feedback_reports (id, room_id, user_id, job_id, body) values (?, ?, ?, ?, ?)",
                UNAVAILABLE_REPORT_ID, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "{\"summary\":{\"status\":\"FAILED\"}}");
    }

    private static String columnType(JdbcTemplate jdbc, String schema, String table, String column) {
        return jdbc.queryForObject("""
                select data_type from information_schema.columns
                where table_schema = ? and table_name = ? and column_name = ?
                """, String.class, schema, table, column);
    }

    private static int columnLength(JdbcTemplate jdbc, String schema, String table, String column) {
        return jdbc.queryForObject("""
                select character_maximum_length from information_schema.columns
                where table_schema = ? and table_name = ? and column_name = ?
                """, Integer.class, schema, table, column);
    }
}
