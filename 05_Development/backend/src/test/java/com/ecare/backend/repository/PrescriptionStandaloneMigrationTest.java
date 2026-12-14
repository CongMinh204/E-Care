package com.ecare.backend.repository;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

import static org.assertj.core.api.Assertions.*;

/** Opt-in SQL Server check against a disposable database, never the application database. */
@EnabledIfEnvironmentVariable(named = "ECARE_LOCAL_STANDALONE_TEST_URL", matches = ".+")
class PrescriptionStandaloneMigrationTest {
    @Test
    void nullableVisitPreservesLinkedPrescriptionsDosesAndForeignKey() throws Exception {
        String url = System.getenv("ECARE_LOCAL_STANDALONE_TEST_URL");
        assertThat(url).matches("jdbc:sqlserver://(localhost|127\\.0\\.0\\.1):[0-9]+;"
                + "databaseName=ecare_rx_standalone_test_[A-Za-z0-9_]+;encrypt=true;trustServerCertificate=true");
        String user = System.getenv("ECARE_DB_USER");
        String password = System.getenv("ECARE_DB_PASSWORD");
        var old = Flyway.configure().dataSource(url, user, password).locations("classpath:db/migration").target("13").load();
        old.migrate();
        try (Connection connection = DriverManager.getConnection(url, user, password)) {
            int patient = scalar(connection, "SELECT TOP (1) patient_id FROM Patient");
            int doctor = scalar(connection, "SELECT TOP (1) doctor_id FROM Doctor");
            int visit = scalar(connection, """
                    INSERT INTO Appointment(patient_id,doctor_id,scheduled_start,scheduled_end,status)
                    OUTPUT INSERTED.appointment_id VALUES (%d,%d,'2026-12-14T08:00:00','2026-12-14T08:30:00','Completed')
                    """.formatted(patient, doctor));
            int rx = scalar(connection, insertRx(patient, doctor, String.valueOf(visit)));
            int item = scalar(connection, """
                    INSERT INTO PrescriptionItem(prescription_id,medicine_name,dosage,unit,frequency_per_day,schedule_times,duration_days)
                    OUTPUT INSERTED.item_id VALUES (%d,N'Historical snapshot',N'1',N'Viên',1,'08:00',7)
                    """.formatted(rx));
            execute(connection, """
                    INSERT INTO MedicationDose(prescription_item_id,patient_id,scheduled_at,status)
                    VALUES (%d,%d,'2026-12-14T08:00:00','Taken'),(%d,%d,'2026-12-15T08:00:00','Missed')
                    """.formatted(item, patient, item, patient));
            int oldChecksum = scalar(connection, "SELECT checksum FROM flyway_schema_history WHERE version='13'");
            assertThatThrownBy(() -> scalar(connection, insertRx(patient, doctor, "NULL"))).isInstanceOf(SQLException.class);
            var next = Flyway.configure().dataSource(url, user, password).locations("classpath:db/migration").load();
            assertThat(next.migrate().migrationsExecuted).isEqualTo(1);
            next.validate();
            assertThat(scalar(connection, "SELECT checksum FROM flyway_schema_history WHERE version='13'")).isEqualTo(oldChecksum);
            assertThat(scalar(connection, "SELECT appointment_id FROM Prescription WHERE prescription_id=" + rx)).isEqualTo(visit);
            assertThat(scalar(connection, "SELECT COUNT(*) FROM MedicationDose WHERE prescription_item_id=" + item + " AND status IN ('Taken','Missed')")).isEqualTo(2);
            assertThat(scalar(connection, "SELECT COUNT(*) FROM PrescriptionItem WHERE item_id=" + item + " AND medicine_name=N'Historical snapshot' AND is_current=1")).isEqualTo(1);
            int standalone = scalar(connection, insertRx(patient, doctor, "NULL"));
            assertThat(scalar(connection, "SELECT COUNT(*) FROM Prescription WHERE prescription_id=" + standalone + " AND appointment_id IS NULL")).isEqualTo(1);
            assertThatThrownBy(() -> scalar(connection, insertRx(patient, doctor, "2147483647"))).isInstanceOf(SQLException.class);
        }
    }

    private String insertRx(int patient, int doctor, String appointment) {
        return "INSERT INTO Prescription(patient_id,doctor_id,appointment_id,start_date,status) OUTPUT INSERTED.prescription_id VALUES ("
                + patient + "," + doctor + "," + appointment + ",'2026-12-14','Active')";
    }

    private int scalar(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var rows = statement.executeQuery(sql)) {
            assertThat(rows.next()).isTrue();
            return rows.getInt(1);
        }
    }

    private void execute(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement()) { statement.executeUpdate(sql); }
    }
}
