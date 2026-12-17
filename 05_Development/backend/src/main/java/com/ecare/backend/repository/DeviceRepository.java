package com.ecare.backend.repository;

import com.ecare.backend.entity.Device;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DeviceRepository extends JpaRepository<Device, Integer> {

    @EntityGraph(attributePaths = "patient")
    Optional<Device> findByDeviceUid(String deviceUid);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from Device d where d.deviceUid = :deviceUid")
    Optional<Device> findForWatchIngestion(@Param("deviceUid") String deviceUid);

    boolean existsByDeviceUidIgnoreCase(String deviceUid);

    /** Every device with its patient, for the Staff devices screen. */
    @EntityGraph(attributePaths = "patient")
    @Query("select d from Device d order by d.deviceUid")
    List<Device> findAllWithPatient();

    /** The device row locked, so two staff members cannot assign it at the same time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from Device d where d.id = :id")
    Optional<Device> findByIdForUpdate(@Param("id") Integer id);

    /** Devices of these patients with this status (the watch each patient wears). */
    List<Device> findByPatientPatientIdInAndStatus(Collection<Integer> patientIds, String status);
}
