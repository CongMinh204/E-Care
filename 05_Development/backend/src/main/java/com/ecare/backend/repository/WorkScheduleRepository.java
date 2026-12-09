package com.ecare.backend.repository;

import com.ecare.backend.entity.WorkSchedule;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkScheduleRepository extends JpaRepository<WorkSchedule, Integer> {

    /** Every shift (Active and Cancelled) of one doctor between two dates, both included. */
    List<WorkSchedule> findAllByUser_UserIdAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
            Integer userId, LocalDate from, LocalDate to);

    /** Only the shifts that take place (status Active). */
    List<WorkSchedule> findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
            Integer userId, String status, LocalDate from, LocalDate to);
}
