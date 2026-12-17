package com.ecare.backend.service;

import com.ecare.backend.dto.live.LiveAlert;
import com.ecare.backend.dto.live.LiveVitals;
import com.ecare.backend.dto.live.VitalHistoryResponse;
import com.ecare.backend.dto.live.WatchDashboardResponse;
import com.ecare.backend.dto.live.WatchDashboardResponse.Accel;
import com.ecare.backend.dto.live.WatchDashboardResponse.LastMinuteHeartRate;
import com.ecare.backend.dto.live.WatchDashboardResponse.Metric;
import com.ecare.backend.dto.live.WatchDashboardResponse.MinuteSample;
import com.ecare.backend.dto.live.WatchDashboardResponse.WatchPatient;
import com.ecare.backend.dto.threshold.WatchThresholds;
import com.ecare.backend.entity.AlertCodes;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.Period;
import java.util.Arrays;
import java.util.List;

/**
 * Live data of the watch board read from the serial port (LiveStore).
 * The board is one device: its Device.device_uid comes from
 * ECARE_SERIAL_DEVICE_UID,
 * and its patient is the one Staff assigned to that device (BR-20).
 */
@Service
public class WatchService {

    private static final long ONLINE_MS = 5_000;
    private static final int SPARK_SIZE = 8;

    private final LiveStore store;
    private final DeviceRepository deviceRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final PatientAccessService patientAccess;
    private final AuditLogService auditLogService;
    private final AlertRepository alertRepository;
    private final DoctorPatientAlertService patientAlertService;
    private final String deviceUid;

    public WatchService(LiveStore store,
            DeviceRepository deviceRepository,
            DoctorRepository doctorRepository,
            UserRepository userRepository,
            PatientAccessService patientAccess,
            AuditLogService auditLogService,
            AlertRepository alertRepository,
            DoctorPatientAlertService patientAlertService,
            @Value("${ecare.serial.device-uid:${ECARE_SERIAL_DEVICE_UID:}}") String deviceUid) {
        this.store = store;
        this.deviceRepository = deviceRepository;
        this.doctorRepository = doctorRepository;
        this.userRepository = userRepository;
        this.patientAccess = patientAccess;
        this.auditLogService = auditLogService;
        this.alertRepository = alertRepository;
        this.patientAlertService = patientAlertService;
        this.deviceUid = deviceUid;
    }

    @Transactional(readOnly = true)
    public WatchDashboardResponse dashboard(CurrentActor actor) {
        Patient patient = watchPatient(actor);
        DoctorInfo doctorInfo = resolveDoctorInfo(patient);

        LiveVitals v = store.latest();
        boolean online = v != null && System.currentTimeMillis() - v.receivedAt() < ONLINE_MS;
        boolean finger = online && v.finger();
        int bpm = finger ? v.bpm() : 0;
        int spo2 = finger ? v.spo2() : 0;

        List<LiveStore.Sample> history = store.history();
        List<LiveStore.Sample> last = history.subList(Math.max(0, history.size() - SPARK_SIZE), history.size());
        List<LiveAlert> open = store.alerts().stream()
                .filter(a -> !AlertCodes.STATE_RESOLVED.equals(a.status)).toList();

        List<LiveStore.Sample> minuteList = store.lastMinuteHistory();
        Integer minHr = minuteList.isEmpty() ? null
                : minuteList.stream().mapToInt(LiveStore.Sample::bpm).min().orElseThrow();
        Integer maxHr = minuteList.isEmpty() ? null
                : minuteList.stream().mapToInt(LiveStore.Sample::bpm).max().orElseThrow();
        List<MinuteSample> minuteSamples = minuteList.stream()
                .map(s -> new MinuteSample(s.t(), s.bpm(), s.spo2()))
                .toList();

        logView(actor, patient, AuditLogService.VIEW_VITALS, "Viewed watch dashboard");
        // The board's thresholds belong to this patient (the watch is assigned to them).
        WatchThresholds limits = store.thresholds();
        return new WatchDashboardResponse(
                toWatchPatient(patient),
                doctorInfo.name(),
                doctorInfo.phone(),
                online,
                finger,
                v == null ? null : v.receivedAt(),
                new Metric(bpm, status("hr", bpm, limits), last.stream().map(LiveStore.Sample::bpm).toList()),
                new Metric(spo2, status("spo2", spo2, limits), last.stream().map(LiveStore.Sample::spo2).toList()),
                new Accel(online ? v.g() : 0, online ? v.max() : 0),
                online && v.help(),
                online && v.fall(),
                online && v.sos(),
                open.isEmpty() ? null : open.get(0),
                open.size(),
                new LastMinuteHeartRate(maxHr, minHr, minuteSamples));
    }

    @Transactional(readOnly = true)
    public VitalHistoryResponse history(CurrentActor actor, String metric) {
        if (!"hr".equals(metric) && !"spo2".equals(metric)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "metric must be hr or spo2");
        }
        logView(actor, watchPatient(actor), AuditLogService.VIEW_VITALS,
                "Viewed vital sign history (" + metric + ")");
        List<VitalHistoryResponse.Point> points = store.history().stream()
                .map(s -> new VitalHistoryResponse.Point(s.t(), "hr".equals(metric) ? s.bpm() : s.spo2()))
                .toList();
        return new VitalHistoryResponse(metric, points);
    }

    @Transactional(readOnly = true)
    public List<LiveAlert> alerts(CurrentActor actor) {
        logView(actor, watchPatient(actor), AuditLogService.VIEW_ALERTS, "Viewed saved watch alerts");
        return store.alerts();
    }

    /**
     * UC-40: the responsible doctor or a family member with an accepted link
     * acknowledges
     * an open alert of the watch's patient (BR-14).
     */
    @Transactional
    public void acknowledge(CurrentActor actor, long alertId) {
        if (!actor.isDoctor() && !actor.isFamilyMember()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        Patient patient = watchPatient(actor);
        if (actor.isDoctor()) {
            patientAlertService.acknowledge(actor, patient.getPatientId(), alertId);
            return;
        }
        // The alert must belong to the watch's patient, not just exist.
        alertRepository.findByIdAndPatientPatientId(alertId, patient.getPatientId())
                .orElseThrow(() -> new ApiException(ErrorCode.ALERT_NOT_FOUND));
        int updated = alertRepository.acknowledgeForFamily(
                patient.getPatientId(), alertId, userRepository.getReferenceById(actor.userId()));
        if (updated == 0) {
            throw new ApiException(ErrorCode.CONFLICT,
                    "Only an open alert with an accepted family link can be acknowledged");
        }
        auditLogService.recordInTransaction(actor.userId(), "ACKNOWLEDGE_ALERT", "Alert", alertId,
                "Family member acknowledged patient alert", actor.ipAddress());
    }

    /**
     * UC-41: only the responsible doctor resolves an alert of the watch's patient
     * (BR-14).
     */
    @Transactional
    public void resolve(CurrentActor actor, long alertId, String note) {
        Patient patient = watchPatient(actor);
        String text = note == null ? "" : note.trim();
        patientAlertService.resolve(actor, patient.getPatientId(), alertId,
                text.length() > 500 ? text.substring(0, 500) : text);
    }

    /**
     * The patient of the watch, after checking the caller may see this patient
     * (BR-21).
     */
    private Patient watchPatient(CurrentActor actor) {
        if (deviceUid == null || deviceUid.isBlank()) {
            throw new ApiException(ErrorCode.DEVICE_NOT_ASSIGNED);
        }
        Patient patient = deviceRepository.findByDeviceUid(deviceUid)
                .filter(d -> "Active".equals(d.getStatus()))
                .map(d -> d.getPatient())
                .orElseThrow(() -> new ApiException(ErrorCode.DEVICE_NOT_ASSIGNED));
        if (patient == null) {
            throw new ApiException(ErrorCode.DEVICE_NOT_ASSIGNED);
        }
        patientAccess.requireCanViewPatient(actor, patient);
        return patient;
    }

    /**
     * BR-21: reading a patient's vital signs or alerts is written to the audit log.
     */
    private void logView(CurrentActor actor, Patient patient, String action, String details) {
        auditLogService.record(actor.userId(), action, "Patient", patient.getPatientId().longValue(), details,
                actor.ipAddress());
    }

    private record DoctorInfo(String name, String phone) {
    }

    private DoctorInfo resolveDoctorInfo(Patient patient) {
        var doctorOpt = patient.getResponsibleDoctorId() != null
                ? doctorRepository.findById(patient.getResponsibleDoctorId())
                : doctorRepository.findAll().stream().findFirst();

        if (doctorOpt.isEmpty()) {
            return new DoctorInfo(null, null);
        }

        var doctor = doctorOpt.get();
        if (doctor.getUser() != null) {
            return new DoctorInfo(doctor.getUser().getFullName(), doctor.getUser().getPhone());
        }

        return new DoctorInfo(null, null);
    }

    private WatchPatient toWatchPatient(Patient patient) {
        var user = userRepository.findById(patient.getUserId());
        String name = user.map(u -> u.getFullName()).orElse("");
        String phone = user.map(u -> u.getPhone()).orElse(null);
        Integer age = patient.getDateOfBirth() == null ? null
                : Period.between(patient.getDateOfBirth(), LocalDate.now()).getYears();
        return new WatchPatient(patient.getPatientId(), patient.getPatientCode(), name, initials(name), age, phone);
    }

    /** "Nguyễn Thị Lan" -> "NL": first letter of the first and last word. */
    static String initials(String name) {
        String[] words = Arrays.stream(name.trim().split("\\s+")).filter(w -> !w.isEmpty()).toArray(String[]::new);
        if (words.length == 0)
            return "";
        String first = words[0].substring(0, 1);
        return words.length == 1 ? first.toUpperCase()
                : (first + words[words.length - 1].substring(0, 1)).toUpperCase();
    }

    /** Level of one live value against the patient's thresholds (personal ones, else the defaults). */
    static String status(String metric, int v, WatchThresholds limits) {
        if (v <= 0)
            return "NONE";
        if ("hr".equals(metric))
            return (limits.isHeartRateLow(v) || limits.isHeartRateHigh(v)) ? "WARNING" : "NORMAL";
        return limits.isSpo2Low(v) ? "WARNING" : "NORMAL";
    }
}
