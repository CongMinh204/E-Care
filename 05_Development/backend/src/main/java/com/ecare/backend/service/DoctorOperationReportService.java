package com.ecare.backend.service;

import com.ecare.backend.dto.report.AssignableDoctorResponse;
import com.ecare.backend.dto.report.DoctorOperationReportResponse;
import com.ecare.backend.dto.report.DoctorOperationReportResponse.DoctorRow;
import com.ecare.backend.dto.report.DoctorOperationReportResponse.Totals;
import com.ecare.backend.dto.report.DoctorPatientsResponse;
import com.ecare.backend.dto.report.DoctorPatientsResponse.DoctorInfo;
import com.ecare.backend.dto.report.DoctorPatientsResponse.PatientRow;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Staff report of doctors: patients managed now, visits in a period, and a doctor's patient list. */
@Service
@RequiredArgsConstructor
public class DoctorOperationReportService {

    /** "Upcoming visit" in the patient list means a booked visit within this many days. */
    static final int UPCOMING_DAYS = 14;

    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final AppointmentRepository appointmentRepository;
    private final UserRepository userRepository;

    /** Without dates the report covers the last 30 days up to today; doctorId filters one doctor. */
    @Transactional(readOnly = true)
    public DoctorOperationReportResponse getReport(Integer doctorId, LocalDate from, LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now();
        LocalDate start = from != null ? from : end.minusDays(29);
        if (start.isAfter(end)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "from date must be before or equal to to date");
        }
        if (doctorId != null && !doctorRepository.existsById(doctorId)) {
            throw new ApiException(ErrorCode.DOCTOR_NOT_FOUND, "Doctor not found");
        }
        LocalDateTime fromTime = start.atStartOfDay();
        LocalDateTime toTime = end.plusDays(1).atStartOfDay();

        Map<Integer, Long> managed = managedByDoctor();
        // Per doctor: visits and distinct patients by status.
        Map<Integer, Map<String, long[]>> visits = new HashMap<>();
        for (Object[] row : appointmentRepository.countByDoctorAndStatus(fromTime, toTime)) {
            visits.computeIfAbsent((Integer) row[0], k -> new HashMap<>())
                    .put((String) row[1], new long[] {(Long) row[2], (Long) row[3]});
        }

        List<DoctorRow> rows = doctorRepository.findAll().stream()
                .filter(d -> doctorId == null || d.getDoctorId().equals(doctorId))
                .sorted(Comparator.comparing((Doctor d) -> d.getUser().getFullName()))
                .map(d -> {
                    Map<String, long[]> byStatus = visits.getOrDefault(d.getDoctorId(), Map.of());
                    return new DoctorRow(d.getDoctorId(), d.getUser().getFullName(), d.getSpecialty(), d.getRoom(),
                            d.getUser().getStatus() == UserStatus.Active,
                            managed.getOrDefault(d.getDoctorId(), 0L),
                            count(byStatus, "Completed", 0), count(byStatus, "Completed", 1),
                            count(byStatus, "Cancelled", 0), count(byStatus, "NoShow", 0));
                })
                .toList();

        long examinedTotal = doctorId == null
                ? appointmentRepository.countExaminedPatients(fromTime, toTime)
                : rows.stream().mapToLong(DoctorRow::examinedPatients).sum();
        Totals totals = new Totals(
                rows.stream().mapToLong(DoctorRow::managedPatients).sum(),
                rows.stream().mapToLong(DoctorRow::completedVisits).sum(),
                examinedTotal,
                rows.stream().mapToLong(DoctorRow::cancelledVisits).sum(),
                rows.stream().mapToLong(DoctorRow::noShowVisits).sum());
        return new DoctorOperationReportResponse(start, end, rows, totals);
    }

    /** The patients the doctor is responsible for now, with the four numbers on top of the screen. */
    @Transactional(readOnly = true)
    public DoctorPatientsResponse getDoctorPatients(Integer doctorId, String keyword) {
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND, "Doctor not found"));
        List<Patient> patients = patientRepository.findByResponsibleDoctorId(doctorId);
        List<Integer> patientIds = patients.stream().map(Patient::getPatientId).toList();

        Map<Integer, User> users = userRepository
                .findAllById(patients.stream().map(Patient::getUserId).toList()).stream()
                .collect(Collectors.toMap(User::getUserId, Function.identity()));
        Map<Integer, LocalDateTime> last = new HashMap<>();
        Map<Integer, LocalDateTime> next = new HashMap<>();
        LocalDateTime now = LocalDateTime.now();
        if (!patientIds.isEmpty()) {
            for (Object[] row : appointmentRepository.findLastCompletedStarts(patientIds)) {
                last.put((Integer) row[0], (LocalDateTime) row[1]);
            }
            for (Object[] row : appointmentRepository.findNextBookedStarts(patientIds, now)) {
                next.put((Integer) row[0], (LocalDateTime) row[1]);
            }
        }

        LocalDateTime upcomingLimit = now.plusDays(UPCOMING_DAYS);
        long followed = patients.stream().filter(p -> "Active".equals(p.getStatus())).count();
        long inactive = patients.stream().filter(p -> "Inactive".equals(p.getStatus())).count();
        long upcoming = patients.stream().filter(p -> {
            LocalDateTime start = next.get(p.getPatientId());
            return start != null && !start.isAfter(upcomingLimit);
        }).count();

        String search = normalize(keyword);
        List<PatientRow> rows = patients.stream()
                .map(p -> {
                    User user = users.get(p.getUserId());
                    return new PatientRow(p.getPatientId(), p.getPatientCode(),
                            user != null ? user.getFullName() : "", user != null ? user.getPhone() : "",
                            p.getGender(), p.getDateOfBirth(), p.getStatus(),
                            last.get(p.getPatientId()), next.get(p.getPatientId()));
                })
                .filter(r -> search.isEmpty()
                        || normalize(r.fullName()).contains(search)
                        || normalize(r.phone()).contains(search))
                .sorted(Comparator.comparing(PatientRow::fullName))
                .toList();

        DoctorInfo info = new DoctorInfo(doctor.getDoctorId(), doctor.getUser().getFullName(),
                doctor.getSpecialty(), doctor.getRoom(), doctor.getUser().getStatus() == UserStatus.Active);
        return new DoctorPatientsResponse(info, patients.size(), followed, inactive, upcoming, rows);
    }

    /** Active doctors with the number of Active patients each one is responsible for now (the "new doctor" list). */
    @Transactional(readOnly = true)
    public List<AssignableDoctorResponse> listAssignableDoctors() {
        Map<Integer, Long> managed = countsOf(patientRepository.countActiveByResponsibleDoctor());
        return doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active).stream()
                .map(d -> new AssignableDoctorResponse(d.getDoctorId(), d.getUser().getFullName(),
                        d.getSpecialty(), d.getRoom(), managed.getOrDefault(d.getDoctorId(), 0L)))
                .toList();
    }

    private Map<Integer, Long> managedByDoctor() {
        return countsOf(patientRepository.countByResponsibleDoctor());
    }

    private static Map<Integer, Long> countsOf(List<Object[]> rows) {
        Map<Integer, Long> managed = new HashMap<>();
        for (Object[] row : rows) {
            managed.put((Integer) row[0], (Long) row[1]);
        }
        return managed;
    }

    private static long count(Map<String, long[]> byStatus, String status, int index) {
        long[] values = byStatus.get(status);
        return values == null ? 0 : values[index];
    }

    /** Lower case, no spaces or accents: the search box matches names and phone numbers loosely. */
    private static String normalize(String text) {
        if (text == null) {
            return "";
        }
        String plain = java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").replace('đ', 'd').replace('Đ', 'D');
        return plain.toLowerCase().replaceAll("\\s+", "");
    }
}
