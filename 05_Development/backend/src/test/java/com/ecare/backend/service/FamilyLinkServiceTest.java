package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.familylink.FamilyLinkItemResponse;
import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.FamilyMember;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.FamilyMemberRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class FamilyLinkServiceTest {

    @Mock
    private FamilyLinkRepository familyLinkRepository;
    @Mock
    private FamilyMemberRepository familyMemberRepository;
    @Mock
    private PatientRepository patientRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private AuditLogService auditLogService;

    @InjectMocks
    private FamilyLinkService service;

    @Test
    void accept_setsPrimaryContactTrueForFirstAcceptedLink() {
        User elderlyUser = makeUser(10, "Elderly", UserRole.ELDERLY);
        User familyUser = makeUser(20, "Son", UserRole.FAMILY_MEMBER);
        Patient patient = new Patient();
        patient.setPatientId(100);
        patient.setUserId(10);

        FamilyMember fm = new FamilyMember();
        fm.setFamilyMemberId(200);
        fm.setUser(familyUser);

        FamilyLink link = new FamilyLink();
        link.setFamilyLinkId(1);
        link.setPatient(patient);
        link.setFamilyMember(fm);
        link.setRequestedBy(20);
        link.setRelationship("Con trai");
        link.setStatus("Pending");
        link.setPrimaryContact(false);
        link.setRequestedAt(LocalDateTime.now());

        when(familyLinkRepository.findDetailedById(1)).thenReturn(Optional.of(link));
        when(familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(100)).thenReturn(List.of());
        when(familyLinkRepository.save(any(FamilyLink.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(10)).thenReturn(Optional.of(elderlyUser));
        when(userRepository.findAllById(any())).thenReturn(List.of(elderlyUser));

        FamilyLinkItemResponse res = service.accept(1, new CurrentActor(10, "Elderly", "127.0.0.1"));

        assertThat(res.status()).isEqualTo("Accepted");
        assertThat(res.primaryContact()).isTrue();
    }

    @Test
    void remove_promotesNextAcceptedLinkWhenPrimaryIsDeleted() {
        User elderlyUser = makeUser(10, "Elderly", UserRole.ELDERLY);
        User familyUser1 = makeUser(20, "Son", UserRole.FAMILY_MEMBER);
        User familyUser2 = makeUser(21, "Daughter", UserRole.FAMILY_MEMBER);

        Patient patient = new Patient();
        patient.setPatientId(100);
        patient.setUserId(10);

        FamilyMember fm1 = new FamilyMember();
        fm1.setFamilyMemberId(200);
        fm1.setUser(familyUser1);

        FamilyMember fm2 = new FamilyMember();
        fm2.setFamilyMemberId(201);
        fm2.setUser(familyUser2);

        FamilyLink primary = new FamilyLink();
        primary.setFamilyLinkId(1);
        primary.setPatient(patient);
        primary.setFamilyMember(fm1);
        primary.setRequestedBy(20);
        primary.setStatus("Accepted");
        primary.setPrimaryContact(true);

        FamilyLink secondary = new FamilyLink();
        secondary.setFamilyLinkId(2);
        secondary.setPatient(patient);
        secondary.setFamilyMember(fm2);
        secondary.setRequestedBy(21);
        secondary.setStatus("Accepted");
        secondary.setPrimaryContact(false);

        when(familyLinkRepository.findDetailedById(1)).thenReturn(Optional.of(primary));
        when(familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(100)).thenReturn(List.of(secondary));
        when(userRepository.findById(10)).thenReturn(Optional.of(elderlyUser));

        service.remove(1, new CurrentActor(10, "Elderly", "127.0.0.1"));

        verify(familyLinkRepository).delete(primary);
        assertThat(secondary.isPrimaryContact()).isTrue();
        verify(familyLinkRepository).save(secondary);
    }

    private static User makeUser(int id, String name, UserRole role) {
        User u = new User();
        u.setUserId(id);
        u.setFullName(name);
        u.setPhone("09000000" + id);
        u.setRole(role);
        u.setStatus(UserStatus.Active);
        return u;
    }
}
