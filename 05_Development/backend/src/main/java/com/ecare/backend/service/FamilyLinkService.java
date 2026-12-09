package com.ecare.backend.service;

import com.ecare.backend.dto.familylink.CreateFamilyLinkRequest;
import com.ecare.backend.dto.familylink.FamilyLinkGroupResponse;
import com.ecare.backend.dto.familylink.FamilyLinkItemResponse;
import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.FamilyMember;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.FamilyMemberRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Family link management between Elderly (Patient) and Family Member (UC-09, UC-11, BR-02). */
@Service
@RequiredArgsConstructor
public class FamilyLinkService {

    private static final String STATUS_PENDING = "Pending";
    private static final String STATUS_ACCEPTED = "Accepted";
    private static final String STATUS_REJECTED = "Rejected";

    private final FamilyLinkRepository familyLinkRepository;
    private final FamilyMemberRepository familyMemberRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public FamilyLinkGroupResponse listForActor(CurrentActor actor) {
        ensureElderlyOrFamily(actor);

        List<FamilyLink> links;
        if (actor.isElderly()) {
            Patient patient = patientRepository.findByUserId(actor.userId())
                    .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient profile not found"));
            links = familyLinkRepository.findActiveOrPendingByPatientId(patient.getPatientId());
        } else {
            FamilyMember member = familyMemberRepository.findByUser_UserId(actor.userId())
                    .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Family member profile not found"));
            links = familyLinkRepository.findActiveOrPendingByFamilyMemberId(member.getFamilyMemberId());
        }

        Map<Integer, User> patientUsersById = loadPatientUsers(links);

        List<FamilyLinkItemResponse> incomingPending = new ArrayList<>();
        List<FamilyLinkItemResponse> outgoingPending = new ArrayList<>();
        List<FamilyLinkItemResponse> accepted = new ArrayList<>();

        for (FamilyLink link : links) {
            FamilyLinkItemResponse item = toItem(link, actor, patientUsersById);
            if (STATUS_ACCEPTED.equals(link.getStatus())) {
                accepted.add(item);
            } else if (STATUS_PENDING.equals(link.getStatus())) {
                if (Objects.equals(link.getRequestedBy(), actor.userId())) {
                    outgoingPending.add(item);
                } else {
                    incomingPending.add(item);
                }
            }
        }
        return new FamilyLinkGroupResponse(incomingPending, outgoingPending, accepted);
    }

    @Transactional
    public FamilyLinkItemResponse sendRequest(CreateFamilyLinkRequest request, CurrentActor actor) {
        ensureElderlyOrFamily(actor);

        String normalizedPhone = request.phone().trim();
        String relationship = request.relationship().trim();
        if (normalizedPhone.isEmpty() || relationship.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Phone and relationship are required");
        }

        User targetUser = userRepository.findByPhone(normalizedPhone)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "No account found with this phone number"));

        if (Objects.equals(targetUser.getUserId(), actor.userId())) {
            throw new ApiException(ErrorCode.INVALID_FAMILY_LINK_TARGET, "Cannot link with your own account");
        }
        if (targetUser.getStatus() != UserStatus.Active) {
            throw new ApiException(ErrorCode.INVALID_FAMILY_LINK_TARGET, "Target account is not active");
        }

        Patient patient;
        FamilyMember familyMember;
        if (actor.isElderly()) {
            if (targetUser.getRole() != UserRole.FAMILY_MEMBER) {
                throw new ApiException(ErrorCode.INVALID_FAMILY_LINK_TARGET, "Target account must be a Family Member");
            }
            patient = patientRepository.findByUserId(actor.userId())
                    .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient profile not found"));
            familyMember = familyMemberRepository.findByUser_UserId(targetUser.getUserId())
                    .orElseThrow(() -> new ApiException(ErrorCode.INVALID_FAMILY_LINK_TARGET, "Family member profile not found"));
        } else {
            if (targetUser.getRole() != UserRole.ELDERLY) {
                throw new ApiException(ErrorCode.INVALID_FAMILY_LINK_TARGET, "Target account must be an Elderly user");
            }
            familyMember = familyMemberRepository.findByUser_UserId(actor.userId())
                    .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Family member profile not found"));
            patient = patientRepository.findByUserId(targetUser.getUserId())
                    .orElseThrow(() -> new ApiException(ErrorCode.INVALID_FAMILY_LINK_TARGET, "Patient profile not found"));
        }

        boolean exists = familyLinkRepository.existsByFamilyMember_FamilyMemberIdAndPatient_PatientIdAndStatusIn(
                familyMember.getFamilyMemberId(),
                patient.getPatientId(),
                List.of(STATUS_PENDING, STATUS_ACCEPTED));
        if (exists) {
            throw new ApiException(ErrorCode.FAMILY_LINK_ALREADY_EXISTS);
        }

        FamilyLink link = new FamilyLink();
        link.setFamilyMember(familyMember);
        link.setPatient(patient);
        link.setRequestedBy(actor.userId());
        link.setRelationship(relationship);
        link.setPrimaryContact(false);
        link.setStatus(STATUS_PENDING);
        link.setRequestedAt(LocalDateTime.now());
        FamilyLink saved = familyLinkRepository.save(link);

        User requester = userRepository.findById(actor.userId()).orElse(null);
        String requesterName = requester != null ? requester.getFullName() : "Người dùng";
        notificationService.send(
                targetUser.getUserId(),
                "FAMILY_LINK_REQUEST",
                "Yêu cầu liên kết mới",
                requesterName + " (" + relationship + ") đã gửi yêu cầu liên kết tài khoản với bạn.",
                "FamilyLink",
                saved.getFamilyLinkId().longValue());

        Map<Integer, User> patientUsersById = loadPatientUsers(List.of(saved));
        return toItem(saved, actor, patientUsersById);
    }

    @Transactional
    public FamilyLinkItemResponse accept(Integer linkId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        FamilyLink link = loadAndVerifyParticipant(linkId, actor);

        if (!STATUS_PENDING.equals(link.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only a pending request can be accepted");
        }
        if (Objects.equals(link.getRequestedBy(), actor.userId())) {
            throw new ApiException(ErrorCode.FORBIDDEN, "Only the recipient can accept a family link request");
        }

        List<FamilyLink> existingAccepted = familyLinkRepository
                .findAcceptedByPatientIdOrderByIdAsc(link.getPatient().getPatientId());
        boolean hasPrimary = existingAccepted.stream().anyMatch(FamilyLink::isPrimaryContact);

        link.setStatus(STATUS_ACCEPTED);
        link.setRespondedAt(LocalDateTime.now());
        if (!hasPrimary) {
            link.setPrimaryContact(true);
        }
        FamilyLink saved = familyLinkRepository.save(link);

        Integer counterpartUserId = counterpartUserId(saved, actor);
        User responder = userRepository.findById(actor.userId()).orElse(null);
        String responderName = responder != null ? responder.getFullName() : "Người dùng";
        notificationService.send(
                counterpartUserId,
                "FAMILY_LINK_ACCEPTED",
                "Yêu cầu liên kết đã được chấp nhận",
                responderName + " đã chấp nhận yêu cầu liên kết tài khoản.",
                "FamilyLink",
                saved.getFamilyLinkId().longValue());

        auditLogService.record(
                actor.userId(),
                "UPDATE_FAMILY_LINK",
                "FamilyLink",
                saved.getFamilyLinkId().longValue(),
                "Accepted family link (primaryContact=" + saved.isPrimaryContact() + ")",
                actor.ipAddress());

        Map<Integer, User> patientUsersById = loadPatientUsers(List.of(saved));
        return toItem(saved, actor, patientUsersById);
    }

    @Transactional
    public void reject(Integer linkId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        FamilyLink link = loadAndVerifyParticipant(linkId, actor);

        if (!STATUS_PENDING.equals(link.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only a pending request can be rejected");
        }
        if (Objects.equals(link.getRequestedBy(), actor.userId())) {
            throw new ApiException(ErrorCode.FORBIDDEN, "Only the recipient can reject a family link request");
        }

        link.setStatus(STATUS_REJECTED);
        link.setRespondedAt(LocalDateTime.now());
        familyLinkRepository.save(link);

        Integer counterpartUserId = counterpartUserId(link, actor);
        User responder = userRepository.findById(actor.userId()).orElse(null);
        String responderName = responder != null ? responder.getFullName() : "Người dùng";
        notificationService.send(
                counterpartUserId,
                "FAMILY_LINK_REJECTED",
                "Yêu cầu liên kết bị từ chối",
                responderName + " đã từ chối yêu cầu liên kết tài khoản.",
                "FamilyLink",
                link.getFamilyLinkId().longValue());

        auditLogService.record(
                actor.userId(),
                "UPDATE_FAMILY_LINK",
                "FamilyLink",
                link.getFamilyLinkId().longValue(),
                "Rejected family link",
                actor.ipAddress());
    }

    @Transactional
    public void remove(Integer linkId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        FamilyLink link = loadAndVerifyParticipant(linkId, actor);

        boolean wasAccepted = STATUS_ACCEPTED.equals(link.getStatus());
        boolean wasPrimary = link.isPrimaryContact();
        Integer patientId = link.getPatient().getPatientId();

        if (STATUS_PENDING.equals(link.getStatus()) && !Objects.equals(link.getRequestedBy(), actor.userId())) {
            throw new ApiException(ErrorCode.FORBIDDEN, "Use reject to decline an incoming request");
        }
        if (!wasAccepted && !STATUS_PENDING.equals(link.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "This family link cannot be removed");
        }

        Integer counterpartUserId = counterpartUserId(link, actor);
        Long targetId = link.getFamilyLinkId().longValue();
        familyLinkRepository.delete(link);
        familyLinkRepository.flush();

        if (wasAccepted && wasPrimary) {
            List<FamilyLink> remaining = familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(patientId);
            if (!remaining.isEmpty()) {
                FamilyLink nextPrimary = remaining.get(0);
                nextPrimary.setPrimaryContact(true);
                familyLinkRepository.save(nextPrimary);
            }
        }

        if (wasAccepted) {
            User remover = userRepository.findById(actor.userId()).orElse(null);
            String removerName = remover != null ? remover.getFullName() : "Người dùng";
            notificationService.send(
                    counterpartUserId,
                    "FAMILY_LINK_REMOVED",
                    "Liên kết tài khoản đã bị hủy",
                    removerName + " đã hủy liên kết tài khoản với bạn.",
                    "FamilyLink",
                    targetId);
        }

        auditLogService.record(
                actor.userId(),
                "REMOVE_FAMILY_LINK",
                "FamilyLink",
                targetId,
                wasAccepted ? "Removed accepted family link" : "Cancelled outgoing family link request",
                actor.ipAddress());
    }

    private FamilyLink loadAndVerifyParticipant(Integer linkId, CurrentActor actor) {
        FamilyLink link = familyLinkRepository.findDetailedById(linkId)
                .orElseThrow(() -> new ApiException(ErrorCode.FAMILY_LINK_NOT_FOUND));
        Integer patientUserId = link.getPatient().getUserId();
        Integer familyUserId = link.getFamilyMember().getUser().getUserId();
        if (!Objects.equals(actor.userId(), patientUserId) && !Objects.equals(actor.userId(), familyUserId)) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return link;
    }

    private Integer counterpartUserId(FamilyLink link, CurrentActor actor) {
        Integer patientUserId = link.getPatient().getUserId();
        Integer familyUserId = link.getFamilyMember().getUser().getUserId();
        return Objects.equals(actor.userId(), patientUserId) ? familyUserId : patientUserId;
    }

    private Map<Integer, User> loadPatientUsers(List<FamilyLink> links) {
        Set<Integer> userIds = links.stream()
                .map(fl -> fl.getPatient().getUserId())
                .collect(Collectors.toSet());
        if (userIds.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getUserId, Function.identity()));
    }

    private FamilyLinkItemResponse toItem(FamilyLink link, CurrentActor actor, Map<Integer, User> patientUsersById) {
        User counterpart;
        if (actor.isElderly()) {
            counterpart = link.getFamilyMember().getUser();
        } else {
            counterpart = patientUsersById.get(link.getPatient().getUserId());
        }
        return new FamilyLinkItemResponse(
                link.getFamilyLinkId(),
                link.getPatient().getPatientId(),
                link.getFamilyMember().getFamilyMemberId(),
                counterpart != null ? counterpart.getUserId() : null,
                counterpart != null ? counterpart.getFullName() : "",
                counterpart != null ? counterpart.getPhone() : "",
                link.getRelationship(),
                link.isPrimaryContact(),
                link.getStatus(),
                link.getRequestedBy(),
                link.getRequestedAt(),
                link.getRespondedAt());
    }

    private static void ensureElderlyOrFamily(CurrentActor actor) {
        if (!actor.isElderly() && !actor.isFamilyMember()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
    }
}
