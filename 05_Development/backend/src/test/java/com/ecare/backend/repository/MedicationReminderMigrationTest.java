package com.ecare.backend.repository;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.sql.DriverManager;
import java.sql.SQLException;

import static org.assertj.core.api.Assertions.*;

/** SQL Server migration check restricted to a disposable local database. */
@EnabledIfEnvironmentVariable(named = "ECARE_LOCAL_MEDICATION_TEST_URL", matches = ".+")
class MedicationReminderMigrationTest {
    @Test
    void reminderProgressBackfillPreservesDoseStatusesAndExistingNotifications() throws Exception {
        String url = System.getenv("ECARE_LOCAL_MEDICATION_TEST_URL");
        assertThat(url).matches("jdbc:sqlserver://(localhost|127\\.0\\.0\\.1):[0-9]+;"
                + "databaseName=ecare_medication_test_[A-Za-z0-9_]+;encrypt=true;trustServerCertificate=true");
        String user = System.getenv("ECARE_DB_USER");
        String password = System.getenv("ECARE_DB_PASSWORD");
        try (var connection = DriverManager.getConnection(url, user, password);
             var sql = connection.createStatement()) {
            sql.execute("CREATE TABLE MedicationDose(dose_id bigint PRIMARY KEY, status nvarchar(30) NOT NULL)");
            sql.execute("CREATE TABLE Notification(notification_type nvarchar(50), reference_type nvarchar(50), reference_id bigint)");
            sql.execute("INSERT MedicationDose VALUES(1,'Pending'),(2,'Taken'),(3,'Missed'),(4,'Pending')");
            sql.execute("INSERT Notification VALUES('MEDICATION_REMINDER','MedicationDose',1),('MEDICATION_REMINDER','MedicationDose',2),('MEDICATION_MISSED','MedicationDose',3)");
            var flyway = Flyway.configure().dataSource(url, user, password).locations("classpath:db/migration")
                    .baselineOnMigrate(true).baselineVersion("18").target("19").load();
            assertThat(flyway.migrate().migrationsExecuted).isEqualTo(1);
            flyway.validate();
            try (var rows = sql.executeQuery("SELECT status,reminder_slot FROM MedicationDose ORDER BY dose_id")) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo("Pending"); assertThat(rows.getInt(2)).isEqualTo(1);
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo("Taken"); assertThat(rows.getInt(2)).isEqualTo(1);
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo("Missed"); assertThat(rows.getInt(2)).isZero();
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo("Pending"); assertThat(rows.getInt(2)).isZero();
            }
            assertThatThrownBy(() -> sql.execute("UPDATE MedicationDose SET reminder_slot=4 WHERE dose_id=1"))
                    .isInstanceOf(SQLException.class);
            sql.execute("INSERT MedicationDose(dose_id,status) VALUES(5,'Pending')");
            try (var rows = sql.executeQuery("SELECT reminder_slot FROM MedicationDose WHERE dose_id=5")) {
                assertThat(rows.next()).isTrue(); assertThat(rows.getInt(1)).isZero();
            }
            try (var rows = sql.executeQuery("SELECT COUNT(*) FROM Notification")) {
                assertThat(rows.next()).isTrue(); assertThat(rows.getInt(1)).isEqualTo(3);
            }
        }
    }
}
