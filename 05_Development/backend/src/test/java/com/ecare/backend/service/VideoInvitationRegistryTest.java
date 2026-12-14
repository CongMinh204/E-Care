package com.ecare.backend.service;

import com.ecare.backend.dto.call.VideoInvitationStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class VideoInvitationRegistryTest {
    private final Instant now = Instant.parse("2026-12-14T10:00:00Z");
    private final Clock clock = mock(Clock.class);
    private final VideoInvitationRegistry registry = new VideoInvitationRegistry(clock);
    VideoInvitationRegistryTest() { when(clock.instant()).thenReturn(now); }

    @Test void pendingExpiresAtSixtySecondsAndIsRetainedForStatus() {
        var invitation = registry.create(1, 10, 2, "Doctor");
        when(clock.instant()).thenReturn(now.plusSeconds(60));
        assertNull(registry.incoming(2));
        assertEquals(VideoInvitationStatus.EXPIRED, registry.require(invitation.id(), 1).status());
        assertEquals(ErrorCode.VIDEO_CALL_EXPIRED, assertThrows(ApiException.class,
                () -> registry.accept(invitation.id(), 2, () -> {})).getErrorCode());
        assertNotNull(registry.create(1, 10, 2, "Doctor"));
    }

    @Test void acceptedRoomIsReopenableButDoesNotReserveAnActiveCall() {
        var invitation = registry.create(1, 10, 2, "Doctor");
        var audit = mock(Runnable.class);
        var accepted = registry.accept(invitation.id(), 2, audit);
        assertEquals(VideoInvitationStatus.ACCEPTED, accepted.status());
        assertEquals(accepted, registry.accept(invitation.id(), 2, audit));
        verify(audit, times(1)).run();
        assertNull(registry.incoming(2));
        assertNotNull(registry.create(1, 10, 2, "Doctor"));
        when(clock.instant()).thenReturn(now.plusSeconds(7199));
        assertEquals(VideoInvitationStatus.ACCEPTED, registry.require(invitation.id(), 2).status());
        when(clock.instant()).thenReturn(now.plusSeconds(7200));
        registry.prune();
        assertEquals(ErrorCode.NOT_FOUND, assertThrows(ApiException.class,
                () -> registry.require(invitation.id(), 2)).getErrorCode());
    }

    @Test void onlyOnePendingInvitationPerParticipantAndRoomsAreOpaque() {
        var invitation = registry.create(1, 10, 2, "Doctor");
        assertTrue(invitation.roomName().matches("ecare-[a-f0-9]{32}"));
        assertNotEquals(invitation.id().replace("-", ""), invitation.roomName().substring(6));
        assertEquals(ErrorCode.VIDEO_CALL_BUSY, assertThrows(ApiException.class,
                () -> registry.create(3, 10, 2, "Other doctor")).getErrorCode());
        assertThrows(ApiException.class, () -> registry.create(1, 20, 4, "Doctor"));
        assertNotNull(registry.create(3, 20, 4, "Other doctor"));
    }

    @Test void onlyPatientAcceptsOrDeclinesAndOnlyDoctorCancels() {
        var invitation = registry.create(1, 10, 2, "Doctor");
        assertEquals(ErrorCode.FORBIDDEN, assertThrows(ApiException.class,
                () -> registry.accept(invitation.id(), 1, () -> {})).getErrorCode());
        assertThrows(ApiException.class, () -> registry.decline(invitation.id(), 1));
        assertThrows(ApiException.class, () -> registry.cancel(invitation.id(), 2));
        assertThrows(ApiException.class, () -> registry.require(invitation.id(), 99));
        assertEquals(VideoInvitationStatus.CANCELLED, registry.cancel(invitation.id(), 1).status());
        assertEquals(VideoInvitationStatus.CANCELLED, registry.cancel(invitation.id(), 1).status());
        assertThrows(ApiException.class, () -> registry.accept(invitation.id(), 2, () -> {}));
    }

    @Test void declinedIsIdempotentButAcceptedCannotBeCancelled() {
        var first = registry.create(1, 10, 2, "Doctor");
        assertEquals(VideoInvitationStatus.DECLINED, registry.decline(first.id(), 2).status());
        assertEquals(VideoInvitationStatus.DECLINED, registry.decline(first.id(), 2).status());
        var second = registry.create(1, 10, 2, "Doctor");
        registry.accept(second.id(), 2, () -> {});
        assertThrows(ApiException.class, () -> registry.cancel(second.id(), 1));
    }

    @Test void auditFailureDoesNotPublishAcceptance() {
        var invitation = registry.create(1, 10, 2, "Doctor");
        assertThrows(IllegalStateException.class, () -> registry.accept(invitation.id(), 2,
                () -> { throw new IllegalStateException("audit failed"); }));
        assertEquals(VideoInvitationStatus.PENDING, registry.require(invitation.id(), 2).status());
    }

    @Test void acceptAndCancelHaveOneWinner() throws Exception {
        var invitation = registry.create(1, 10, 2, "Doctor");
        var start = new CountDownLatch(1);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var accept = executor.submit(() -> { start.await(); return attempt(() -> registry.accept(invitation.id(), 2, () -> {})); });
            var cancel = executor.submit(() -> { start.await(); return attempt(() -> registry.cancel(invitation.id(), 1)); });
            start.countDown();
            assertNotEquals(accept.get(), cancel.get());
        }
    }

    @Test void capacityIsBoundedAndPruningReleasesIt() {
        for (int i = 1; i <= 1000; i++) registry.create(i, i, i + 10000, "Doctor");
        assertEquals(ErrorCode.VIDEO_CALL_CAPACITY, assertThrows(ApiException.class,
                () -> registry.create(2000, 2000, 12000, "Doctor")).getErrorCode());
        when(clock.instant()).thenReturn(now.plusSeconds(7200));
        registry.prune();
        assertNotNull(registry.create(2000, 2000, 12000, "Doctor"));
    }

    private boolean attempt(Runnable operation) {
        try { operation.run(); return true; } catch (ApiException ex) { return false; }
    }
}
