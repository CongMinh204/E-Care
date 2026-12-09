package com.ecare.backend.dto.live;

import java.util.List;

/** metric: hr | spo2; one point every 30 seconds, last 24 hours. */
public record VitalHistoryResponse(String metric, List<Point> points) {

    public record Point(long t, int v) {}
}
