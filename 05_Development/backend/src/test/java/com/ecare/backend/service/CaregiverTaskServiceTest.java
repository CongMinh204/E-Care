package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.caretask.CareTaskResponse;
import com.ecare.backend.dto.caretask.CreateCareTaskRequest;
import com.ecare.backend.dto.caretask.NextAvailableResponse;
import com.ecare.backend.dto.caretask.NotifyLateArrivalRequest;
import com.ecare.backend.dto.caretask.ReassignCaregiverRequest;
import com.ecare.backend.dto.caretask.StaffCancelCareTaskRequest;
import com.ecare.backend.dto.caretask.SubmitCareTaskFeedbackRequest;
import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverRepository;
import com.ecare.backend.repository.CaregiverTaskRepository;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import com.ecare.backend.repository.ChronicConditionRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class CaregiverTaskServiceTest {

    @Mock
    private CaregiverTaskRepository caregiverTaskRepository;
    @Mock
    private CaregiverTaskTypeRepository caregiverTaskTypeRepository;
    @Mock
    private CaregiverRepository caregiverRepository;
    @Mock
    private PatientRepository patientRepository;
    @Mock
    private FamilyLinkRepository familyLinkRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private MedicalRecordRepository medicalRecordRepository;
    @Mock
    private ChronicConditionRepository chronicConditionRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private AuditLogService auditLogService;

    @InjectMocks
    private CaregiverTaskService service;

    private Patient patient;
    private User elderlyUser;
    private CaregiverTaskType taskType;
    private Caregiver cg1;
    private Caregiver cg2;

    @BeforeEach
    void setUp() {
        elderlyUser = new User();
        elderlyUser.setUserId(10);
        elderlyUser.setFullName("Nguyen Van A");
        elderlyUser.setRole(UserRole.ELDERLY);
        elderlyUser.setStatus(UserStatus.Active);

        patient = new Patient();
        patient.setPatientId(100);
        patient.setUserId(10);
        patient.setPatientCode("BN001");
        patient.setStatus("Inactive"); // New self-registered patient can still book caregiver task

        taskType = new CaregiverTaskType();
        taskType.setId(1);
        taskType.setTaskName("Ho tro sinh hoat");
        taskType.setEstimatedDurationMin(60);
        taskType.setIsActive(true);

        cg1 = makeCaregiver(1, 21, "Caregiver One");
        cg2 = makeCaregiver(2, 22, "Caregiver Two");
    }

    @Test
    void createTask_assignsCaregiverWithFewestOpenTasksThatDay() {
        LocalDateTime reqStart = LocalDateTime.now().plusDays(1).withHour(10).withMinute(0).withSecond(0).withNano(0);
        CurrentActor actor = new CurrentActor(10, "Elderly", "127.0.0.1");

        // cg1 already has 1 non-overlapping task earlier that day; cg2 has 0 tasks
        CaregiverTask earlierTask = new CaregiverTask();
        earlierTask.setAssignedCaregiver(cg1);
        earlierTask.setStatus(CaregiverTaskService.STATUS_ASSIGNED);
        earlierTask.setPreferredStart(reqStart.minusHours(2));
        earlierTask.setPreferredEnd(reqStart.minusHours(1));

        when(patientRepository.findByUserId(10)).thenReturn(Optional.of(patient));
        when(caregiverTaskTypeRepository.findById(1)).thenReturn(Optional.of(taskType));
        when(caregiverRepository.findAllByUserStatus(UserStatus.Active)).thenReturn(List.of(cg1, cg2));
        when(caregiverTaskRepository.findByAssignedCaregiverIdInAndStatusIn(anyCollection(), anyCollection()))
                .thenReturn(List.of(earlierTask));
        when(userRepository.findById(10)).thenReturn(Optional.of(elderlyUser));
        when(caregiverTaskRepository.save(any(CaregiverTask.class))).thenAnswer(inv -> {
            CaregiverTask saved = inv.getArgument(0);
            saved.setId(501);
            return saved;
        });

        CareTaskResponse res = service.createTask(
                new CreateCareTaskRequest(null, 1, reqStart, null, "Need warm water"), actor);

        assertThat(res.id()).isEqualTo(501);
        assertThat(res.assignedCaregiverId()).isEqualTo(2);
        assertThat(res.status()).isEqualTo(CaregiverTaskService.STATUS_ASSIGNED);
        assertThat(res.preferredEnd()).isEqualTo(reqStart.plusMinutes(60));
        assertThat(res.requestNote()).isEqualTo("Need warm water");
        assertThat(res.hourlyRateTotal()).isEqualTo(CareTaskMetadataHelper.DEFAULT_HOURLY_RATE);
        assertThat(res.estimatedCost()).isEqualTo(CareTaskMetadataHelper.DEFAULT_HOURLY_RATE);
    }

    @Test
    void createTask_multiServiceCustomDuration_sumsHourlyRatesAndMultipliesByHours() {
        LocalDateTime reqStart = LocalDateTime.now().plusHours(2).withSecond(0).withNano(0);
        LocalDateTime reqEnd = reqStart.plusMinutes(150); // 2.5 hours
        CurrentActor actor = new CurrentActor(10, "Elderly", "127.0.0.1");

        taskType.setDescription(CareTaskMetadataHelper.encodeCatalogDescription(120_000L, "Ho tro an uong"));
        CaregiverTaskType type2 = new CaregiverTaskType();
        type2.setId(2);
        type2.setTaskName("Di dao");
        type2.setEstimatedDurationMin(30);
        type2.setDescription(CareTaskMetadataHelper.encodeCatalogDescription(80_000L, "Di dao nhe"));
        type2.setIsActive(true);

        when(patientRepository.findByUserId(10)).thenReturn(Optional.of(patient));
        when(caregiverTaskTypeRepository.findById(1)).thenReturn(Optional.of(taskType));
        when(caregiverTaskTypeRepository.findById(2)).thenReturn(Optional.of(type2));
        when(caregiverRepository.findAllByUserStatus(UserStatus.Active)).thenReturn(List.of(cg1));
        when(caregiverTaskRepository.findByAssignedCaregiverIdInAndStatusIn(anyCollection(), anyCollection()))
                .thenReturn(List.of());
        when(userRepository.findById(10)).thenReturn(Optional.of(elderlyUser));
        when(caregiverTaskRepository.save(any(CaregiverTask.class))).thenAnswer(inv -> {
            CaregiverTask saved = inv.getArgument(0);
            saved.setId(502);
            return saved;
        });

        CareTaskResponse res = service.createTask(
                new CreateCareTaskRequest(null, null, List.of(1, 2), reqStart, reqEnd, "Can nuoc am"), actor);

        assertThat(res.selectedServiceIds()).containsExactly(1, 2);
        assertThat(res.selectedServices()).containsExactly("Ho tro sinh hoat", "Di dao");
        assertThat(res.hourlyRateTotal()).isEqualTo(200_000L);
        assertThat(res.durationHours()).isEqualTo(2.5);
        assertThat(res.estimatedCost()).isEqualTo(500_000L);
        assertThat(res.requestNote()).isEqualTo("Can nuoc am");
    }

    @Test
    void createTask_whenAllCaregiversBusy_throws409WithNextAvailableMinutes() {
        LocalDateTime reqStart = LocalDateTime.now().plusHours(1).withSecond(0).withNano(0);
        CurrentActor actor = new CurrentActor(10, "Elderly", "127.0.0.1");

        CaregiverTask busy1 = new CaregiverTask();
        busy1.setAssignedCaregiver(cg1);
        busy1.setStatus(CaregiverTaskService.STATUS_ASSIGNED);
        busy1.setPreferredStart(reqStart.minusMinutes(15));
        busy1.setPreferredEnd(reqStart.plusMinutes(45));

        CaregiverTask busy2 = new CaregiverTask();
        busy2.setAssignedCaregiver(cg2);
        busy2.setStatus(CaregiverTaskService.STATUS_ASSIGNED);
        busy2.setPreferredStart(reqStart.minusMinutes(30));
        busy2.setPreferredEnd(reqStart.plusMinutes(25));

        when(patientRepository.findByUserId(10)).thenReturn(Optional.of(patient));
        when(caregiverTaskTypeRepository.findById(1)).thenReturn(Optional.of(taskType));
        when(caregiverRepository.findAllByUserStatus(UserStatus.Active)).thenReturn(List.of(cg1, cg2));
        when(caregiverTaskRepository.findByAssignedCaregiverIdInAndStatusIn(anyCollection(), anyCollection()))
                .thenReturn(List.of(busy1, busy2));

        assertThatThrownBy(() -> service.createTask(
                new CreateCareTaskRequest(null, 1, reqStart, null, null), actor))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getErrorCode()).isEqualTo(ErrorCode.NO_AVAILABLE_CAREGIVER);
                    assertThat(apiEx.getPayload()).isInstanceOf(NextAvailableResponse.class);
                    NextAvailableResponse payload = (NextAvailableResponse) apiEx.getPayload();
                    assertThat(payload.nextAvailableInMinutes()).isEqualTo(25L);
                    assertThat(payload.nextAvailableAt()).isEqualTo(reqStart.plusMinutes(25));
                });
    }

    @Test
    void cancelTask_blockedAfterCheckIn() {
        CaregiverTask inProgress = new CaregiverTask();
        inProgress.setId(701);
        inProgress.setPatient(patient);
        inProgress.setCaregiverTaskType(taskType);
        inProgress.setAssignedCaregiver(cg1);
        inProgress.setStatus(CaregiverTaskService.STATUS_IN_PROGRESS);
        inProgress.setCheckInTime(LocalDateTime.now().minusMinutes(5));

        when(caregiverTaskRepository.findDetailedById(701)).thenReturn(Optional.of(inProgress));

        assertThatThrownBy(() -> service.cancelTask(701, new CurrentActor(10, "Elderly", "127.0.0.1")))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.TASK_CANNOT_CANCEL);
    }

    @Test
    void checkOut_requiresNonEmptyTaskResult() {
        CaregiverTask inProgress = new CaregiverTask();
        inProgress.setId(702);
        inProgress.setPatient(patient);
        inProgress.setCaregiverTaskType(taskType);
        inProgress.setAssignedCaregiver(cg1);
        inProgress.setStatus(CaregiverTaskService.STATUS_IN_PROGRESS);
        inProgress.setTaskResult("   ");

        when(caregiverRepository.findByUser_UserId(21)).thenReturn(Optional.of(cg1));
        when(caregiverTaskRepository.findDetailedById(702)).thenReturn(Optional.of(inProgress));

        assertThatThrownBy(() -> service.checkOut(702, new CurrentActor(21, "Caregiver", "127.0.0.1")))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.TASK_RESULT_REQUIRED);
    }

    @Test
    void directCheckInCheckOut_andOptionalCustomerFeedback_alertsStaff() {
        LocalDateTime now = LocalDateTime.now().withNano(0);
        CaregiverTask task = new CaregiverTask();
        task.setId(703);
        task.setPatient(patient);
        task.setCaregiverTaskType(taskType);
        task.setRequestedBy(elderlyUser);
        task.setAssignedCaregiver(cg1);
        task.setPreferredStart(now.plusMinutes(15));
        task.setPreferredEnd(now.plusMinutes(75));
        task.setStatus(CaregiverTaskService.STATUS_ASSIGNED);
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(List.of(1), 100_000L, 100_000L, "Can nuoc am"));

        User staffUser = new User();
        staffUser.setUserId(2);
        staffUser.setFullName("Staff One");
        staffUser.setRole(UserRole.STAFF);
        staffUser.setStatus(UserStatus.Active);

        when(caregiverRepository.findByUser_UserId(21)).thenReturn(Optional.of(cg1));
        when(caregiverTaskRepository.findDetailedById(703)).thenReturn(Optional.of(task));
        when(caregiverTaskRepository.save(any(CaregiverTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(10)).thenReturn(Optional.of(elderlyUser));
        when(userRepository.findByRoleInOrderByFullNameAsc(List.of(UserRole.STAFF))).thenReturn(List.of(staffUser));
        when(familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(100)).thenReturn(List.of());
        when(medicalRecordRepository.findByPatientPatientId(100)).thenReturn(Optional.empty());

        CurrentActor caregiverActor = new CurrentActor(21, "Caregiver", "127.0.0.1");
        CurrentActor elderlyActor = new CurrentActor(10, "Elderly", "127.0.0.1");

        // 1. Caregiver checks in directly -> status becomes In Progress with checkInTime set
        var checkedIn = service.checkIn(703, caregiverActor);
        assertThat(checkedIn.status()).isEqualTo(CaregiverTaskService.STATUS_IN_PROGRESS);
        assertThat(checkedIn.checkInTime()).isNotNull();

        // 2. Customer optionally submits feedback (e.g. NOT_ARRIVED) -> saved & alerts staff
        var withFeedback = service.submitFeedback(
                703,
                new SubmitCareTaskFeedbackRequest("NOT_ARRIVED", "Chưa thấy người chăm sóc tới nhà"),
                elderlyActor);
        assertThat(withFeedback.customerFeedbackType()).isEqualTo("NOT_ARRIVED");
        assertThat(withFeedback.customerFeedbackMessage()).isEqualTo("Chưa thấy người chăm sóc tới nhà");
        assertThat(withFeedback.customerFeedbackAt()).isNotNull();
        assertThat(withFeedback.requestNote()).isEqualTo("Can nuoc am");

        // 3. Caregiver saves result & checks out directly -> status becomes Completed, feedback preserved
        task.setTaskResult("Da ho tro an uong day du");
        var checkedOut = service.checkOut(703, caregiverActor);
        assertThat(checkedOut.status()).isEqualTo(CaregiverTaskService.STATUS_COMPLETED);
        assertThat(checkedOut.checkOutTime()).isNotNull();
        assertThat(checkedOut.customerFeedbackType()).isEqualTo("NOT_ARRIVED");
    }

    @Test
    void lateArrival_alertsStaffOnceAndAllowsStaffToNotifyFamily() {
        LocalDateTime now = LocalDateTime.now().withNano(0);
        CaregiverTask lateTask = new CaregiverTask();
        lateTask.setId(704);
        lateTask.setPatient(patient);
        lateTask.setCaregiverTaskType(taskType);
        lateTask.setRequestedBy(elderlyUser);
        lateTask.setAssignedCaregiver(cg1);
        lateTask.setPreferredStart(now.minusMinutes(25));
        lateTask.setPreferredEnd(now.plusMinutes(35));
        lateTask.setStatus(CaregiverTaskService.STATUS_ASSIGNED);
        lateTask.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(List.of(1), 100_000L, 100_000L, null));

        User staffUser = new User();
        staffUser.setUserId(2);
        staffUser.setFullName("Staff One");
        staffUser.setRole(UserRole.STAFF);
        staffUser.setStatus(UserStatus.Active);

        when(caregiverTaskRepository.findAllDetailedOrderByPreferredStartDesc()).thenReturn(List.of(lateTask));
        when(userRepository.findByRoleInOrderByFullNameAsc(List.of(UserRole.STAFF))).thenReturn(List.of(staffUser));
        when(userRepository.findAllById(anyCollection())).thenReturn(List.of(elderlyUser));
        when(caregiverTaskRepository.save(any(CaregiverTask.class))).thenAnswer(inv -> inv.getArgument(0));

        // 1st scheduler run alerts staff once
        int firstRun = service.detectAndAlertLateTasks();
        assertThat(firstRun).isEqualTo(1);
        // 2nd scheduler run does not spam duplicate alert
        int secondRun = service.detectAndAlertLateTasks();
        assertThat(secondRun).isEqualTo(0);

        // Staff notifies Elderly & Family of late arrival
        when(caregiverTaskRepository.findDetailedById(704)).thenReturn(Optional.of(lateTask));
        when(userRepository.findById(10)).thenReturn(Optional.of(elderlyUser));
        when(familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(100)).thenReturn(List.of());
        when(medicalRecordRepository.findByPatientPatientId(100)).thenReturn(Optional.empty());

        var detail = service.notifyFamilyOfLateArrival(
                704, new NotifyLateArrivalRequest(15, "Dang ket xe"), new CurrentActor(2, "Staff", "127.0.0.1"));
        assertThat(detail.isLate()).isTrue();
        assertThat(detail.lateMinutes()).isGreaterThanOrEqualTo(25L);
        assertThat(detail.lateNotifiedAt()).isNotNull();
    }

    @Test
    void staffCanReassignToFreeCaregiver_andCancelNoShowTask() {
        LocalDateTime now = LocalDateTime.now().withNano(0);
        CaregiverTask task = new CaregiverTask();
        task.setId(705);
        task.setPatient(patient);
        task.setCaregiverTaskType(taskType);
        task.setRequestedBy(elderlyUser);
        task.setAssignedCaregiver(cg1);
        task.setPreferredStart(now.minusMinutes(20));
        task.setPreferredEnd(now.plusMinutes(40));
        task.setStatus(CaregiverTaskService.STATUS_ASSIGNED);
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                List.of(1), 100_000L, 100_000L, null, null, now.minusMinutes(5), now.minusMinutes(2), "Can nuoc am"));

        when(caregiverTaskRepository.findDetailedById(705)).thenReturn(Optional.of(task));
        when(caregiverRepository.findAllByUserStatus(UserStatus.Active)).thenReturn(List.of(cg1, cg2));
        when(caregiverRepository.findById(2)).thenReturn(Optional.of(cg2));
        when(caregiverTaskRepository.findByAssignedCaregiverIdInAndStatusIn(anyCollection(), anyCollection()))
                .thenReturn(List.of(task));
        when(caregiverTaskRepository.save(any(CaregiverTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(10)).thenReturn(Optional.of(elderlyUser));
        when(familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(100)).thenReturn(List.of());
        when(medicalRecordRepository.findByPatientPatientId(100)).thenReturn(Optional.empty());

        // 1. Available caregivers excludes current cg1 and lists free cg2
        var candidates = service.listAvailableCaregiversForTask(705);
        assertThat(candidates).hasSize(1);
        assertThat(candidates.get(0).caregiverId()).isEqualTo(2);

        // 2. Staff reassigns to cg2 -> caregiver updated, lateNotifiedAt reset, note preserved
        CurrentActor staffActor = new CurrentActor(2, "Staff", "127.0.0.1");
        var reassigned = service.reassignCaregiver(
                705, new ReassignCaregiverRequest(2, "Nhan vien cu bi hong xe"), staffActor);
        assertThat(reassigned.assignedCaregiverId()).isEqualTo(2);
        assertThat(reassigned.lateNotifiedAt()).isNull();
        assertThat(reassigned.requestNote()).isEqualTo("Can nuoc am");

        // 3. Staff cancels no-show task -> status becomes Cancelled
        var cancelled = service.cancelTaskByStaff(
                705, new StaffCancelCareTaskRequest("Khong co nguoi thay the"), staffActor);
        assertThat(cancelled.status()).isEqualTo(CaregiverTaskService.STATUS_CANCELLED);
    }

    private static Caregiver makeCaregiver(int id, int userId, String name) {
        User u = new User();
        u.setUserId(userId);
        u.setFullName(name);
        u.setRole(UserRole.CAREGIVER);
        u.setStatus(UserStatus.Active);
        Caregiver cg = new Caregiver();
        cg.setId(id);
        cg.setUser(u);
        return cg;
    }
}
