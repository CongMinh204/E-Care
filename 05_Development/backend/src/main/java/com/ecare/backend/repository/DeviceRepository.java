package com.ecare.backend.repository;

import com.ecare.backend.entity.Device;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface DeviceRepository extends JpaRepository<Device, Integer> {

    @EntityGraph(attributePaths = "patient")
    Optional<Device> findByDeviceUid(String deviceUid);
}
