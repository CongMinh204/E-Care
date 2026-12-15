package com.ecare.backend.service;

import com.ecare.backend.dto.live.LiveVitals;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Adapter for the serial reader; persistence and detection belong to LiveStore. */
@Service
@RequiredArgsConstructor
public class WatchIngestionService {
    private final LiveStore store;

    public void onData(LiveVitals vitals) {
        store.onData(vitals);
    }

    public void onEvent(String event) {
        store.onEvent(event);
    }
}
