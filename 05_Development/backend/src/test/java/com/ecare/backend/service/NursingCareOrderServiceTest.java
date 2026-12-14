package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.careorder.CreateNursingCareOrderRequest;
import com.ecare.backend.dto.caretask.NextAvailableResponse;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Nurse;
import com.ecare.backend.entity.NursingCareOrder;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.NurseRepository;
import com.ecare.backend.repository.NursingCareOrderRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.VitalReadingRepository;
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
class NursingCareOrderServiceTest {

    @Mock
    private NursingCareOrderRepository orderRepository;
    @Mock
    private NurseRepository nurseRepository;
    @Mock
    private DoctorRepository doctorRepository;
    @Mock
    private PatientRepository patientRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private VitalReadingRepository vitalReadingRepository;
    @Mock
    private MedicationDoseRepository medicationDoseRepository;
    @Mock
    private PrescriptionRepository prescriptionRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private AuditLogService auditLogService;

    @InjectMocks
    private NursingCareOrderService service;

    private Doctor doctor;
    private Patient patient;
    private Nurse nurse;

    @BeforeEach
    void setUp() {
        User docUser = new User();
        docUser.setUserId(5);
        docUser.setFullName("BS. Minh");
        docUser.setRole(UserRole.DOCTOR);
        docUser.setStatus(UserStatus.Active);

        doctor = new Doctor();
        doctor.setDoctorId(50);
        doctor.setUser(docUser);

        patient = new Patient();
        patient.setPatientId(100);
        patient.setUserId(10);
        patient.setPatientCode("BN001");
        patient.setResponsibleDoctorId(50);

        User nurseUser = new User();
        nurseUser.setUserId(30);
        nurseUser.setFullName("Dieu duong Lan");
        nurseUser.setRole(UserRole.NURSE);
        nurseUser.setStatus(UserStatus.Active);

        nurse = new Nurse();
        nurse.setId(300);
        nurse.setUser(nurseUser);
    }

    @Test
    void createOrder_blocksDoctorWhoIsNotResponsible() {
        patient.setResponsibleDoctorId(99);
        when(doctorRepository.findDoctorIdByUserId(5)).thenReturn(Optional.of(50));
        when(doctorRepository.findById(50)).thenReturn(Optional.of(doctor));
        when(patientRepository.findById(100)).thenReturn(Optional.of(patient));

        LocalDateTime start = LocalDateTime.now().plusHours(1);
        CreateNursingCareOrderRequest req = new CreateNursingCareOrderRequest(
                100, "Do huyet ap", "Đo chỉ số sinh tồn", "Do 2 lan", start, start.plusMinutes(30), true, false);

        assertThatThrownBy(() -> service.createOrder(req, new CurrentActor(5, "Doctor", "127.0.0.1")))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.NOT_RESPONSIBLE_DOCTOR);
    }

    @Test
    void createOrder_whenAllNursesBusy_throws409WithNextAvailableMinutes() {
        LocalDateTime start = LocalDateTime.now().plusHours(1).withSecond(0).withNano(0);
        LocalDateTime end = start.plusMinutes(30);

        NursingCareOrder busyOrder = new NursingCareOrder();
        busyOrder.setAssignedNurse(nurse);
        busyOrder.setStatus(NursingCareOrderService.STATUS_OPEN);
        busyOrder.setScheduledStart(start.minusMinutes(10));
        busyOrder.setScheduledEnd(start.plusMinutes(40));

        when(doctorRepository.findDoctorIdByUserId(5)).thenReturn(Optional.of(50));
        when(doctorRepository.findById(50)).thenReturn(Optional.of(doctor));
        when(patientRepository.findById(100)).thenReturn(Optional.of(patient));
        when(nurseRepository.findAllByUserStatus(UserStatus.Active)).thenReturn(List.of(nurse));
        when(orderRepository.findByAssignedNurseIdInAndStatus(anyCollection(), any()))
                .thenReturn(List.of(busyOrder));

        CreateNursingCareOrderRequest req = new CreateNursingCareOrderRequest(
                100, "Thay bang", "Thay băng", "Ve sinh vet thuong", start, end, false, false);

        assertThatThrownBy(() -> service.createOrder(req, new CurrentActor(5, "Doctor", "127.0.0.1")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getErrorCode()).isEqualTo(ErrorCode.NO_AVAILABLE_NURSE);
                    NextAvailableResponse payload = (NextAvailableResponse) apiEx.getPayload();
                    assertThat(payload.nextAvailableInMinutes()).isEqualTo(40L);
                    assertThat(payload.nextAvailableAt()).isEqualTo(start.plusMinutes(40));
                });
    }

    @Test
    void confirmDose_rejectsDoseOutsideOrderWindow() {
        LocalDateTime start = LocalDateTime.now().minusMinutes(10);
        LocalDateTime end = start.plusMinutes(60);

        NursingCareOrder order = new NursingCareOrder();
        order.setId(901);
        order.setPatient(patient);
        order.setDoctor(doctor);
        order.setAssignedNurse(nurse);
        order.setStatus(NursingCareOrderService.STATUS_OPEN);
        order.setScheduledStart(start);
        order.setScheduledEnd(end);
        order.setCheckInTime(start.plusMinutes(2));
        order.setRequiresMedAdmin(true);

        MedicationDose outsideDose = new MedicationDose();
        outsideDose.setDoseId(55L);
        outsideDose.setPatient(patient);
        outsideDose.setScheduledAt(end.plusHours(2));
        outsideDose.setStatus("Pending");

        when(nurseRepository.findByUser_UserId(30)).thenReturn(Optional.of(nurse));
        when(orderRepository.findDetailedById(901)).thenReturn(Optional.of(order));
        when(medicationDoseRepository.findPrescriptionIdByDoseId(55L)).thenReturn(Optional.of(100));
        when(prescriptionRepository.findByIdForUpdate(100)).thenReturn(Optional.of(new com.ecare.backend.entity.Prescription()));
        when(medicationDoseRepository.findById(55L)).thenReturn(Optional.of(outsideDose));

        assertThatThrownBy(() -> service.confirmDose(901, 55L, new CurrentActor(30, "Nurse", "127.0.0.1")))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.DOSE_OUT_OF_ORDER_WINDOW);
    }
}
