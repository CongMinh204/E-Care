package com.ecare.backend.repository;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

import static org.assertj.core.api.Assertions.*;

/** Opt-in SQL Server test. The caller creates and removes a dedicated disposable local database. */
@EnabledIfEnvironmentVariable(named = "ECARE_LOCAL_MIGRATION_TEST_URL", matches = ".+")
class PrescriptionMedicineMigrationTest {
    @Test
    void v11PreservesLegacyRowsAndDosesAndEnforcesCurrentMedicineIdentity() throws Exception {
        String url = System.getenv("ECARE_LOCAL_MIGRATION_TEST_URL");
        assertThat(url).matches("jdbc:sqlserver://(localhost|127\\.0\\.0\\.1):1433;"
                + "databaseName=ecare_rx_identity_test_[A-Za-z0-9_]+;encrypt=true;trustServerCertificate=true");
        String user = System.getenv("ECARE_DB_USER");
        String password = System.getenv("ECARE_DB_PASSWORD");
        Flyway old = Flyway.configure().dataSource(url, user, password)
                .locations("classpath:db/migration").target("10").load();
        old.migrate();
        Integer v10Checksum = old.info().current().getChecksum();

        try (Connection connection = DriverManager.getConnection(url, user, password)) {
            int patient = scalar(connection, "SELECT TOP (1) patient_id FROM Patient");
            int doctor = scalar(connection, "SELECT TOP (1) doctor_id FROM Doctor");
            int appointment = scalar(connection, """
                    INSERT INTO Appointment(patient_id,doctor_id,scheduled_start,scheduled_end,status)
                    OUTPUT INSERTED.appointment_id
                    VALUES (%d,%d,'2026-12-10T08:00:00','2026-12-10T08:30:00','Completed')
                    """.formatted(patient, doctor));
            int prescription = scalar(connection, """
                    INSERT INTO Prescription(patient_id,doctor_id,appointment_id,start_date,status)
                    OUTPUT INSERTED.prescription_id VALUES (%d,%d,%d,'2026-12-10','Active')
                    """.formatted(patient, doctor, appointment));
            int first = scalar(connection, legacyInsert(prescription));
            int second = scalar(connection, legacyInsert(prescription));
            execute(connection, """
                    INSERT INTO MedicationDose(prescription_item_id,patient_id,scheduled_at,status)
                    VALUES (%d,%d,'2026-12-10T07:30:00','Taken'),
                           (%d,%d,'2026-12-11T07:30:00','Missed')
                    """.formatted(first, patient, second, patient));

            Flyway upgraded = Flyway.configure().dataSource(url, user, password)
                    .locations("classpath:db/migration").load();
            assertThat(upgraded.migrate().migrationsExecuted).isEqualTo(1);
            upgraded.validate();
            assertThat(upgraded.info().current().getVersion().getVersion()).isEqualTo("11");
            assertThat(scalar(connection, "SELECT checksum FROM flyway_schema_history WHERE version='10'"))
                    .isEqualTo(v10Checksum);
            assertThat(scalar(connection, "SELECT COUNT(*) FROM PrescriptionItem WHERE prescription_id="
                    + prescription + " AND medicine_id IS NULL AND is_current=1")).isEqualTo(2);
            assertThat(scalar(connection, "SELECT COUNT(*) FROM PrescriptionItem WHERE medicine_name=N'Legacy duplicate'"))
                    .isEqualTo(2);
            assertThat(scalar(connection, "SELECT COUNT(*) FROM MedicationDose WHERE prescription_item_id IN ("
                    + first + "," + second + ") AND status IN ('Taken','Missed')")).isEqualTo(2);

            int medicine = scalar(connection, "SELECT TOP (1) medicine_id FROM Medicine ORDER BY medicine_id");
            int current = scalar(connection, currentInsert(prescription, medicine));
            assertThatThrownBy(() -> scalar(connection, currentInsert(prescription, medicine)))
                    .isInstanceOf(SQLException.class);
            execute(connection, "UPDATE PrescriptionItem SET is_current=0 WHERE item_id=" + current);
            scalar(connection, currentInsert(prescription, medicine));
            assertThat(scalar(connection, "SELECT COUNT(*) FROM PrescriptionItem WHERE prescription_id="
                    + prescription + " AND medicine_id=" + medicine + " AND is_current=1")).isEqualTo(1);
            assertThatThrownBy(() -> scalar(connection, currentInsert(prescription, Integer.MAX_VALUE)))
                    .isInstanceOf(SQLException.class);
        }
    }

    private String legacyInsert(int prescription) {
        return """
                INSERT INTO PrescriptionItem(prescription_id,medicine_name,dosage,unit,
                frequency_per_day,schedule_times,duration_days)
                OUTPUT INSERTED.item_id VALUES (%d,N'Legacy duplicate',N'1',N'Viên',1,'07:30',3)
                """.formatted(prescription);
    }

    private String currentInsert(int prescription, int medicine) {
        return """
                INSERT INTO PrescriptionItem(prescription_id,medicine_id,medicine_name,dosage,unit,
                frequency_per_day,schedule_times,duration_days)
                OUTPUT INSERTED.item_id VALUES (%d,%d,N'Catalog snapshot',N'1',N'Viên',1,'07:30',3)
                """.formatted(prescription, medicine);
    }

    private int scalar(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var rows = statement.executeQuery(sql)) {
            assertThat(rows.next()).isTrue();
            return rows.getInt(1);
        }
    }

    private void execute(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement()) {
            statement.executeUpdate(sql);
        }
    }
}
