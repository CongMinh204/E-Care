package com.ecare.backend.scheduler;

import com.ecare.backend.service.CaregiverTaskService;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Periodically checks for assigned caregiver tasks that have passed their scheduled start time
 * by 15+ minutes without check-in, and alerts active Staff so they can contact the caregiver
 * and notify the patient & family.
 */
@Component
@RequiredArgsConstructor
public class CaregiverLateArrivalScheduler {

    private static final Logger log = LoggerFactory.getLogger(CaregiverLateArrivalScheduler.class);

    private final CaregiverTaskService caregiverTaskService;

    @Scheduled(fixedDelay = 60_000L, initialDelay = 30_000L)
    public void checkLateArrivals() {
        try {
            int alerted = caregiverTaskService.detectAndAlertLateTasks();
            if (alerted > 0) {
                log.info("Alerted staff about {} late caregiver task(s)", alerted);
            }
        } catch (Exception ex) {
            log.error("Failed to run CaregiverLateArrivalScheduler", ex);
        }
    }
}
