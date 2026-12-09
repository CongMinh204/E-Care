package com.ecare.backend.service;

import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Temporary in-memory store so the mobile screens work (lost on restart).
 * Replace it with SymptomReport / SymptomReportItem in the database later,
 * keeping the JSON shape of SymptomReportController.
 */
@Component
public class SymptomStore {

    public static class Reply {
        public String doctor;
        public String message;
        public Instant at = Instant.now();
    }

    public static class Report {
        public long id;
        public Integer patientId;
        public String patientCode;
        public String patientName;
        public List<String> symptoms;
        public String severity;          // MILD | MODERATE | SEVERE
        public boolean dangerous;
        public String note;
        public Instant createdAt = Instant.now();
        public String status = "SENT";   // SENT | REPLIED
        public Reply reply;              // null until the doctor replies
    }

    private static final Set<String> LEVELS = Set.of("MILD", "MODERATE", "SEVERE");

    private final List<Report> reports = new CopyOnWriteArrayList<>();
    private final AtomicLong seq = new AtomicLong(1);

    public List<Report> list() {
        List<Report> l = new ArrayList<>(reports);
        l.sort(Comparator.comparing((Report r) -> r.createdAt).reversed());
        return l;
    }

    public Optional<Report> find(long id) {
        return reports.stream().filter(r -> r.id == id).findFirst();
    }

    public Report create(Integer patientId, String patientCode, String patientName, List<String> symptoms, String severity,
                         boolean dangerous, String note) {
        Report r = new Report();
        r.id = seq.getAndIncrement();
        r.patientId = patientId;
        r.patientCode = patientCode;
        r.patientName = patientName;
        r.symptoms = List.copyOf(symptoms);
        r.severity = severity != null && LEVELS.contains(severity) ? severity : "MODERATE";
        r.dangerous = dangerous;
        String n = note == null ? "" : note.trim();
        r.note = n.length() > 500 ? n.substring(0, 500) : n;
        reports.add(r);
        return r;
    }

    public Optional<Report> reply(long id, String doctor, String message) {
        return reports.stream().filter(r -> r.id == id).findFirst().map(r -> {
            Reply p = new Reply();
            p.doctor = doctor;
            p.message = message;
            r.reply = p;
            r.status = "REPLIED";
            return r;
        });
    }
}
