package com.ecare.backend.repository;

import com.ecare.backend.entity.Alert;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AlertRepository extends JpaRepository<Alert, Long> {

    List<Alert> findByTriggeredAtBetween(LocalDateTime from, LocalDateTime to);
}
