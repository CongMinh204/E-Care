package com.ecare.backend.repository;

import com.ecare.backend.entity.Patient;
import com.ecare.backend.dto.patient.PatientSummaryResponse;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PatientRepository extends JpaRepository<Patient, Integer> {

    Optional<Patient> findByUserId(Integer userId);

    /** Loads and locks the patient row so that two bookings for the same patient run one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Patient p where p.patientId = :patientId")
    Optional<Patient> lockById(@Param("patientId") Integer patientId);

    Optional<Patient> findByPatientCode(String patientCode);

    List<Patient> findByResponsibleDoctorId(Integer responsibleDoctorId);

    List<Patient> findByStatus(String status);

    /** Patients each doctor is responsible for now: rows of {doctorId, count}. */
    @Query("select p.responsibleDoctorId, count(p) from Patient p "
            + "where p.responsibleDoctorId is not null group by p.responsibleDoctorId")
    List<Object[]> countByResponsibleDoctor();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Patient p where p.patientId = :patientId")
    Optional<Patient> findByIdForUpdate(@Param("patientId") Integer patientId);

    @Modifying
    @Query("update Patient p set p.videoRoomName = :roomName where p.patientId = :patientId and p.videoRoomName is null")
    void assignVideoRoomName(@Param("patientId") Integer patientId, @Param("roomName") String roomName);

    @Query("""
            select new com.ecare.backend.dto.patient.PatientSummaryResponse(
                p.patientId, p.patientCode, u.fullName, u.phone, p.dateOfBirth,
                p.gender, p.responsibleDoctorId, p.status)
            from Patient p join User u on u.userId = p.userId
            where p.responsibleDoctorId = :doctorId
            order by p.patientCode, p.patientId
            """)
    List<PatientSummaryResponse> findSummariesForDoctor(@Param("doctorId") Integer doctorId);

    /** Same as above but only Active patients: the number shown in the "responsible doctor" list. */
    @Query("select p.responsibleDoctorId, count(p) from Patient p "
            + "where p.responsibleDoctorId is not null and p.status = 'Active' group by p.responsibleDoctorId")
    List<Object[]> countActiveByResponsibleDoctor();

    /** Ids of the patients whose code, name (accent-insensitive) or phone matches the LIKE pattern. */
    @Query("""
            select p.patientId from Patient p join User u on u.userId = p.userId
            where p.patientCode like :pattern escape '\\'
               or u.phone like :pattern escape '\\'
               or replace(collate(u.fullName as Latin1_General_CI_AI), 'đ', 'd') like :pattern escape '\\'
            """)
    List<Integer> findIdsBySearch(@Param("pattern") String pattern);
}
